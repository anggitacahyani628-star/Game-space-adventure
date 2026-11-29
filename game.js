
// ===== Ambil data dari halaman login =====
// Kunci harus sama dengan yang disimpan di script.js (halaman login)
const username = localStorage.getItem("playerUsername");
const level = localStorage.getItem("gameLevel") || "easy";

// Kalau belum login, kembali ke halaman login
if (!username) {
    window.location.href = "index.html";
}

const LEVELS = {
    easy:   { label: "Mudah",  asteroidSpeed: 2,   spawnEvery: 60, lives: 3 },
    medium: { label: "Sedang", asteroidSpeed: 3.2, spawnEvery: 42, lives: 3},
    hard:   { label: "Susah",  asteroidSpeed: 4.5, spawnEvery: 28, lives: 3},
};
const config = LEVELS[level] || LEVELS.easy;

document.getElementById("playerName").textContent = username;
document.getElementById("levelName").textContent = config.label;

// ===== Setup canvas =====
const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");
const W = canvas.width;
const H = canvas.height;

// ===== Gambar (taruh di folder assets/) =====
const bgImg = new Image();
bgImg.src = "assets/Space-bg2.jpeg";      // gambar langit berbintang

// Hapus background putih + potong area kosong otomatis.
// Butuh dijalankan lewat server (mis. Live Server), bukan file://
function buildSprite(raw, fallback) {
    const w = raw.naturalWidth;
    const h = raw.naturalHeight;
    try {
        const c = document.createElement("canvas");
        c.width = w;
        c.height = h;
        const cx = c.getContext("2d");
        cx.drawImage(raw, 0, 0);
        const img = cx.getImageData(0, 0, w, h);
        const d = img.data;
        let minX = w, minY = h, maxX = 0, maxY = 0;
        for (let y = 0; y < h; y++) {
            for (let x = 0; x < w; x++) {
                const i = (y * w + x) * 4;
                const isWhite = d[i] > 235 && d[i + 1] > 235 && d[i + 2] > 235;
                if (isWhite) {
                    d[i + 3] = 0;
                } else if (d[i + 3] > 0) {
                    if (x < minX) minX = x;
                    if (x > maxX) maxX = x;
                    if (y < minY) minY = y;
                    if (y > maxY) maxY = y;
                }
            }
        }
        cx.putImageData(img, 0, 0);
        return { src: c, sx: minX, sy: minY, sw: maxX - minX + 1, sh: maxY - minY + 1 };
    } catch (err) {
        // Cadangan: potong kasar bagian tengah gambar
        return { src: raw, sx: w * fallback.x, sy: h * fallback.y, sw: w * fallback.w, sh: h * fallback.h };
    }
}

// Pesawat
const jetRaw = new Image();
jetRaw.src = "assets/aset-pesawat.png";
let jetSprite = null;             // { src, sx, sy, sw, sh }
jetRaw.onload = () => {
    jetSprite = buildSprite(jetRaw, { x: 0.30, y: 0.25, w: 0.37, h: 0.32 });
};

// Meteor
const meteorRaw = new Image();
meteorRaw.src = "assets/aset-meteor.png";
let meteorSprite = null;
meteorRaw.onload = () => {
    meteorSprite = buildSprite(meteorRaw, { x: 0.31, y: 0.25, w: 0.13, h: 0.20 });
};

const scoreEl = document.getElementById("score");
const livesEl = document.getElementById("lives");
const overlay = document.getElementById("overlay");
const overlayTitle = document.getElementById("overlayTitle");
const overlayText = document.getElementById("overlayText");
const startBtn = document.getElementById("startBtn");

let player, bullets, asteroids, bgY, score, lives, frame, running, keys;

function resetGame() {
    player = { x: W / 2, y: H - 70, w: 40, h: 40, speed: 6, cooldown: 0, invincible: 0 };
    bullets = [];
    asteroids = [];
    bgY = 0;
    score = 0;
    lives = 3;
    frame = 0;
    keys = {};
    scoreEl.textContent = score;
    livesEl.textContent = lives;
}

// ===== Input =====
window.addEventListener("keydown", (e) => {
    keys[e.code] = true;
    if (e.code === "Space") e.preventDefault();
});
window.addEventListener("keyup", (e) => { keys[e.code] = false; });

// Kontrol sentuh / mouse: pesawat mengikuti jari, menembak otomatis
let pointerActive = false;
function movePointer(e) {
    const rect = canvas.getBoundingClientRect();
    player.x = ((e.clientX - rect.left) / rect.width) * W;
}
canvas.addEventListener("pointerdown", (e) => { pointerActive = true; movePointer(e); });
canvas.addEventListener("pointermove", (e) => { if (pointerActive) movePointer(e); });
window.addEventListener("pointerup", () => { pointerActive = false; });

// ===== Logika =====
function shoot() {
    bullets.push({ x: player.x, y: player.y - 20, r: 4, speed: 9 });
    player.cooldown = 12;
}

function spawnAsteroid() {
    const r = Math.random() * 18 + 14;
    asteroids.push({
        x: Math.random() * (W - r * 2) + r,
        y: -r,
        r,
        speed: config.asteroidSpeed + Math.random() * 1.5,
    });
}

function hit(a, b) {
    const dx = a.x - b.x;
    const dy = a.y - b.y;
    return Math.hypot(dx, dy) < a.r + b.r;
}

function update() {
    frame++;

    // Gerak pemain
    if (keys["ArrowLeft"] || keys["KeyA"]) player.x -= player.speed;
    if (keys["ArrowRight"] || keys["KeyD"]) player.x += player.speed;
    player.x = Math.max(player.w / 2, Math.min(W - player.w / 2, player.x));

    // Tembak
    if (player.cooldown > 0) player.cooldown--;
    if ((keys["Space"] || pointerActive) && player.cooldown === 0) shoot();
    if (player.invincible > 0) player.invincible--;

    // Peluru
    bullets.forEach((b) => (b.y -= b.speed));
    bullets = bullets.filter((b) => b.y > -10);

    // Asteroid
    if (frame % config.spawnEvery === 0) spawnAsteroid();
    asteroids.forEach((a) => (a.y += a.speed));

    // Peluru kena asteroid
    for (const a of asteroids) {
        for (const b of bullets) {
            if (!a.dead && !b.dead && hit(a, b)) {
                a.dead = true;
                b.dead = true;
                score += 10;
                scoreEl.textContent = score;
            }
        }
    }

    // Asteroid kena pemain
    const playerBox = { x: player.x, y: player.y, r: 20 };
    for (const a of asteroids) {
        if (!a.dead && player.invincible === 0 && hit(a, playerBox)) {
            a.dead = true;
            lives--;
            livesEl.textContent = lives;
            player.invincible = 90;
            if (lives <= 0) return gameOver();
        }
    }

    asteroids = asteroids.filter((a) => !a.dead && a.y < H + 50);
    bullets = bullets.filter((b) => !b.dead);

    // Background bergerak ke bawah
    bgY += 1.5;
}

// ===== Gambar =====
function drawShip() {
    if (player.invincible > 0 && Math.floor(frame / 5) % 2 === 0) return; // berkedip
    ctx.save();
    ctx.translate(player.x, player.y);

    if (jetSprite) {
        const dw = 64;
        const dh = dw * (jetSprite.sh / jetSprite.sw);
        ctx.imageSmoothingEnabled = false; // biar pixel art tetap tajam
        ctx.drawImage(
            jetSprite.src,
            jetSprite.sx, jetSprite.sy, jetSprite.sw, jetSprite.sh,
            -dw / 2, -dh / 2, dw, dh
        );
        ctx.restore();
        return;
    }

    // Cadangan kalau gambar belum termuat
    ctx.fillStyle = "#5ee7ff";
    ctx.beginPath();
    ctx.moveTo(0, -22);
    ctx.lineTo(18, 18);
    ctx.lineTo(0, 10);
    ctx.lineTo(-18, 18);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#ff9f43";
    ctx.beginPath();
    ctx.moveTo(-6, 14);
    ctx.lineTo(0, 24 + Math.random() * 6);
    ctx.lineTo(6, 14);
    ctx.fill();
    ctx.restore();
}

function draw() {
    ctx.clearRect(0, 0, W, H);

    // Background langit (digambar 2x supaya scroll tanpa putus)
    if (bgImg.complete && bgImg.naturalWidth > 0) {
        const bgH = W * (bgImg.naturalHeight / bgImg.naturalWidth);
        const offset = bgY % bgH;
        for (let y = offset - bgH; y < H; y += bgH) {
            ctx.drawImage(bgImg, 0, y, W, bgH);
        }
    }

    ctx.fillStyle = "#ffe066";
    bullets.forEach((b) => {
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
        ctx.fill();
    });

    ctx.fillStyle = "#8a7f72";
    ctx.strokeStyle = "#5c534a";
    ctx.lineWidth = 3;
    asteroids.forEach((a) => {
        if (meteorSprite) {
            // Batu meteor ada di bagian bawah gambar, api di atasnya
            const dw = a.r * 2.3;
            const dh = dw * (meteorSprite.sh / meteorSprite.sw);
            ctx.imageSmoothingEnabled = false;
            ctx.drawImage(
                meteorSprite.src,
                meteorSprite.sx, meteorSprite.sy, meteorSprite.sw, meteorSprite.sh,
                a.x - dw / 2, a.y - dh * 0.86, dw, dh
            );
        } else {
            ctx.beginPath();
            ctx.arc(a.x, a.y, a.r, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
        }
    });

    drawShip();
}

// ===== Loop & state =====
function loop() {
    if (!running) return;
    update();
    if (running) draw();
    requestAnimationFrame(loop);
}

function startGame() {
    resetGame();
    overlay.classList.add("hidden");
    running = true;
    loop();
}

function gameOver() {
    running = false;
    draw();

    const bestKey = "best_" + level;
    const best = Number(localStorage.getItem(bestKey) || 0);
    if (score > best) localStorage.setItem(bestKey, score);

    overlayTitle.textContent = "MISI GAGAL";
    overlayText.innerHTML =
        `Skor kamu: <b>${score}</b><br>Skor terbaik (${config.label}): <b>${Math.max(score, best)}</b>`;
    startBtn.textContent = "COBA LAGI";
    overlay.classList.remove("hidden");
}

startBtn.addEventListener("click", startGame);
resetGame();
draw();