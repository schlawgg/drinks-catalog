/*
 * Практикум 14. Найпростіший локальний сервер на вбудованому модулі http (без залежностей).
 * Сервер одночасно:
 *   1) віддає JSON-дані рецептів через власні ендпоінти (заміна TheCocktailDB з практикуму 9):
 *        GET /api/cocktails?search=...  - пошук рецептів за назвою
 *        GET /api/cocktails/:id         - один рецепт або 404
 *   2) роздає статичні файли застосунку (index.html, css, js, assets) з батьківської теки.
 * Один порт - один origin, тому fetch з браузера не блокується політикою CORS.
 * Запуск: cd server && npm start (або node server.js), далі відкрити http://localhost:3000
 */

const http = require('http');
const fs = require('fs');
const path = require('path');

// Локальні дані варіанта 15: 8 рецептів у тій самій формі, що й відповідь TheCocktailDB
const cocktails = require('./cocktails.json');

const PORT = 3000;
const ROOT = path.join(__dirname, '..');   // тека з index.html, css/, js/, assets/

// Content-Type для статичних файлів за розширенням
const MIME_TYPES = {
    '.html': 'text/html; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.png': 'image/png',
    '.svg': 'image/svg+xml',
    '.ico': 'image/x-icon'
};

// Практикум 15: заголовок безпеки для всіх відповідей - браузер не «вгадує» тип вмісту
// (наприклад, не виконає JSON чи текст як HTML/скрипт), а бере лише вказаний Content-Type
const SECURITY_HEADERS = {
    'X-Content-Type-Options': 'nosniff'
};

// Відповідь у форматі JSON з правильним статус-кодом і Content-Type
function sendJson(res, statusCode, data) {
    res.writeHead(statusCode, { ...SECURITY_HEADERS, 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify(data));
}

// ----- API -----

function handleApi(req, res, url) {
    if (req.method !== 'GET') {
        sendJson(res, 405, { error: 'Метод не підтримується' });
        return;
    }

    // GET /api/cocktails?search=... - пошук за назвою (без search - усі рецепти)
    if (url.pathname === '/api/cocktails') {
        const search = (url.searchParams.get('search') || '').trim().toLowerCase();
        const found = cocktails.filter(cocktail => cocktail.strDrink.toLowerCase().includes(search));

        console.log(`GET /api/cocktails?search=${search} → знайдено: ${found.length}`);
        // як і TheCocktailDB: якщо нічого не знайдено - { drinks: null } зі статусом 200
        sendJson(res, 200, { drinks: found.length > 0 ? found : null });
        return;
    }

    // GET /api/cocktails/:id - один рецепт або 404
    const match = url.pathname.match(/^\/api\/cocktails\/([^/]+)$/);
    if (match) {
        const id = match[1];
        const cocktail = cocktails.find(item => item.idDrink === id);

        if (!cocktail) {
            console.log(`GET /api/cocktails/${id} → 404`);
            sendJson(res, 404, { error: `Рецепт з id «${id}» не знайдено` });
            return;
        }

        console.log(`GET /api/cocktails/${id} → ${cocktail.strDrink}`);
        sendJson(res, 200, { drinks: [cocktail] });
        return;
    }

    // будь-який інший шлях /api/... - теж 404 з JSON-повідомленням
    console.log(`${req.method} ${url.pathname} → 404`);
    sendJson(res, 404, { error: 'Ендпоінт не знайдено' });
}

// ----- Статичні файли -----

function sendNotFound(res) {
    res.writeHead(404, { ...SECURITY_HEADERS, 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('404: файл не знайдено');
}

function serveStatic(req, res, url) {
    const pathname = url.pathname === '/' ? '/index.html' : url.pathname;
    const filePath = path.normalize(path.join(ROOT, pathname));
    const relativePath = path.relative(ROOT, filePath);
    const parts = relativePath.split(path.sep);

    // не віддаємо файли поза текою проєкту, приховані файли (.git) і код сервера
    if (relativePath.startsWith('..') || path.isAbsolute(relativePath) ||
        parts.some(part => part.startsWith('.')) || parts[0] === 'server') {
        sendNotFound(res);
        return;
    }

    fs.readFile(filePath, (error, content) => {
        if (error) {
            sendNotFound(res);
            return;
        }
        const extension = path.extname(filePath).toLowerCase();
        res.writeHead(200, { ...SECURITY_HEADERS, 'Content-Type': MIME_TYPES[extension] || 'application/octet-stream' });
        res.end(content);
    });
}

// ----- Сервер -----

const server = http.createServer((req, res) => {
    let url;
    try {
        url = new URL(req.url, `http://${req.headers.host}`);
        decodeURIComponent(url.pathname);   // перевірка коректності адреси
    } catch (error) {
        sendJson(res, 400, { error: 'Некоректна адреса запиту' });
        return;
    }

    if (url.pathname.startsWith('/api/')) {
        handleApi(req, res, url);
    } else {
        serveStatic(req, res, url);
    }
});

server.listen(PORT, () => {
    console.log(`Сервер запущено на http://localhost:${PORT}`);
    console.log(`Рецептів у локальних даних: ${cocktails.length}`);
});