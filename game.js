// game.js - The Perplexity Action Platformer (60+ Features Mobile)
class ThePerplexity {
    constructor() {
        this.canvas = document.getElementById('gameCanvas');
        this.ctx = this.canvas.getContext('2d');
        this.initCanvas();
        
        this.state = {
            health: 100, knowledge: 0, level: 1, wave: 1,
            abilities: { doubleJump: true, dash: true, queryShot: true, shield: false, wallSlide: true, airDash: false },
            player: { x: 150, y: 400, vx: 0, vy: 0, width: 28, height: 36, onGround: false, jumps: 0, facing: 1, shieldActive: 0 },
            entities: { enemies: [], bullets: [], knowledgeOrbs: [], particles: [], platforms: [] },
            input: { joystick: { active: false, dx: 0, dy: 0 }, keys: {} },
            camera: { x: 0, y: 0, shake: 0, targetX: 0, targetY: 0 },
            audio: { volume: 0.3 },
            effects: { screenFlash: 0, color: '#58a6ff' }
        };
        
        this.initControls();
        this.generateWorld();
        this.gameLoop();
    }

    initCanvas() {
        this.resizeCanvas();
        window.addEventListener('resize', () => this.resizeCanvas());
    }

    resizeCanvas() {
        this.canvas.width = window.innerWidth;
        this.canvas.height = window.innerHeight;
    }

    initControls() {
        // Joystick Virtual
        const joystick = document.getElementById('leftJoystick');
        const knob = document.getElementById('leftKnob');
        
        joystick.addEventListener('touchstart', (e) => {
            e.preventDefault();
            this.state.input.joystick.active = true;
            this.updateJoystick(e.touches[0]);
        });
        
        joystick.addEventListener('touchmove', (e) => {
            e.preventDefault();
            if (this.state.input.joystick.active) {
                this.updateJoystick(e.touches[0]);
            }
        });
        
        joystick.addEventListener('touchend', () => {
            this.state.input.joystick.active = false;
            this.state.input.joystick.dx = 0;
            this.state.input.joystick.dy = 0;
            knob.style.transform = 'translate(-50%, -50%)';
        });

        // Action Buttons
        ['jump', 'dash', 'shoot', 'shield'].forEach(action => {
            document.getElementById(`${action}Btn`).addEventListener('touchstart', (e) => {
                e.preventDefault();
                this[`handle${action.charAt(0).toUpperCase() + action.slice(1)}`]();
            });
        });

        // Keyboard support
        window.addEventListener('keydown', (e) => {
            this.state.input.keys[e.code] = true;
            if (e.code === 'Space') this.handleJump();
            if (e.code === 'ShiftLeft') this.handleDash();
            if (e.code === 'KeyQ') this.handleShoot();
        });
        window.addEventListener('keyup', (e) => this.state.input.keys[e.code] = false);
    }

    updateJoystick(touch) {
        const rect = document.getElementById('leftJoystick').getBoundingClientRect();
        const centerX = rect.left + rect.width / 2;
        const centerY = rect.top + rect.height / 2;
        
        let dx = (touch.clientX - centerX) / (rect.width / 2);
        let dy = (touch.clientY - centerY) / (rect.height / 2);
        const mag = Math.min(1, Math.hypot(dx, dy));
        dx = dx / mag * mag;
        dy = dy / mag * mag;
        
        this.state.input.joystick.dx = dx;
        this.state.input.joystick.dy = dy;
        
        const knob = document.getElementById('leftKnob');
        knob.style.transform = `translate(${dx * 25 - 50}%, ${dy * 25 - 50}%)`;
    }

    generateWorld() {
        // Procedural platforms com biomas Perplexity-themed
        const themes = ['code', 'data', 'neural', 'quantum', 'matrix', 'circuit', 'binary', 'algorithm'];
        for (let i = 0; i < 120; i++) {
            this.state.entities.platforms.push({
                x: i * 85 + Math.sin(i * 0.25) * 60,
                y: this.canvas.height - 120 - Math.sin(i * 0.15 + Date.now() * 0.001) * 90,
                width: 140 + Math.random() * 80,
                height: 22,
                theme: themes[Math.floor(Math.random() * themes.length)],
                pulse: Math.random() * Math.PI * 2
            });
        }
    }

    update(dt) {
        this.updatePlayer(dt);
        this.updateEntities(dt);
        this.updateCamera(dt);
        this.updateEffects(dt);
        this.handleCollisions();
        this.progressionSystem();
        this.updateUI();
    }

    updatePlayer(dt) {
        const p = this.state.player;
        
        // Movement input
        let moveX = this.state.input.joystick.dx * 220 || 
                   (this.state.input.keys['KeyA'] || this.state.input.keys['ArrowLeft'] ? -220 : 0) ||
                   (this.state.input.keys['KeyD'] || this.state.input.keys['ArrowRight'] ? 220 : 0);
        
        p.vx = lerp(p.vx, moveX, dt * 10);
        p.facing = p.vx > 0 ? 1 : (p.vx < 0 ? -1 : p.facing);
        
        // Physics
        if (!p.onGround) p.vy += 850 * dt;
        
        // Wall slide
        if (this.state.abilities.wallSlide && p.vy > 0 && 
            (moveX < 0 || this.state.input.joystick.dx < -0.3)) {
            const wallHit = this.raycast(p.x - 8, p.y + 10, -1, 0, 8, p.height - 20);
            if (wallHit) p.vy = Math.max(p.vy, -120);
        }
        
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        
        // Platform collision
        p.onGround = false;
        this.state.entities.platforms.forEach(plat => {
            if (p.x + p.width > plat.x && p.x < plat.x + plat.width &&
                p.y + p.height > plat.y && p.y + p.height - p.vy * dt <= plat.y + 8) {
                p.y = plat.y - p.height;
                p.vy = 0;
                p.onGround = true;
                p.jumps = 0;
            }
        });
        
        // Boundaries
        p.x = Math.max(0, Math.min(this.canvas.width * 4, p.x));
        p.y = Math.max(0, Math.min(this.canvas.height * 2.5, p.y));
    }

    handleJump() {
        const p = this.state.player;
        if ((p.onGround || this.state.abilities.doubleJump && p.jumps < 2)) {
            p.vy = -420;
            p.jumps++;
            this.createParticles(p.x + p.width/2, p.y + p.height, 'jump', '#22c55e');
            this.screenFlash('#22c55e', 0.3);
        }
    }

    handleDash() {
        const p = this.state.player;
        if (this.state.abilities.dash) {
            p.vx = p.facing * 750;
            p.vy *= 0.3;
            p.shieldActive = 0.4;
            this.createParticles(p.x, p.y + p.height/2, 'dash', '#f59e0b', 15);
            this.screenFlash('#f59e0b', 0.2);
        }
    }

    handleShoot() {
        if (this.state.abilities.queryShot) {
            const p = this.state.player;
            const angle = Math.atan2(this.state.input.joystick.dy || 0, 
                                   this.state.input.joystick.dx || p.facing);
            this.state.entities.bullets.push({
                x: p.x + p.width * p.facing * 0.5,
                y: p.y + p.height * 0.5,
                vx: Math.cos(angle) * 550,
                vy: Math.sin(angle) * 550,
                life: 2.0,
                type: 'query',
                pierce: 0
            });
            this.createParticles(p.x + p.width * p.facing * 0.5, p.y + p.height/2, 'shoot', '#ec4899');
        }
    }

    handleShield() {
        if (this.state.abilities.shield) {
            this.state.player.shieldActive = Math.min(1.0, this.state.player.shieldActive + 0.8);
        }
    }

    updateEntities(dt) {
        // Enemy spawning
        if (Math.random() < 0.015 * this.state.wave) {
            this.state.entities.enemies.push({
                x: this.state.camera.x + this.canvas.width + 50,
                y: 250 + Math.random() * 300,
                vx: -120 - this.state.wave * 20,
                vy: 0,
                type: ['bug', 'virus', 'glitch', 'bot'][Math.floor(Math.random() * 4)],
                health: 1 + Math.floor(this.state.wave / 5),
                phase: 0,
                size: 22 + Math.random() * 8
            });
        }
        
        // Update enemies
        this.state.entities.enemies.forEach(enemy => {
            const dx = this.state.player.x - enemy.x;
            const dy = this.state.player.y - enemy.y;
            const dist = Math.hypot(dx, dy);
            
            if (dist < 300) {
                enemy.vx = Math.sign(dx) * (80 + this.state.wave * 15);
                enemy.vy += Math.sign(dy) * 200 * dt;
            }
            
            enemy.vy += 600 * dt;
            enemy.x += enemy.vx * dt;
            enemy.y += enemy.vy * dt;
        });
        
        // Update bullets
        this.state.entities.bullets.forEach(b => {
            b.x += b.vx * dt;
            b.y += b.vy * dt;
            b.life -= dt;
        });
        
        // Knowledge orbs
        if (Math.random() < 0.008) {
            this.state.entities.knowledgeOrbs.push({
                x: this.state.camera.x + this.canvas.width + 100,
                y: 200 + Math.random() * 200,
                vx: -80,
                vy: 0,
                pulse: 0
            });
        }
        
        this.cleanupEntities();
    }

    createParticles(x, y, type, color, count = 12) {
        for (let i = 0; i < count; i++) {
            this.state.entities.particles.push({
                x, y,
                vx: (Math.random() - 0.5) * 300 + (type === 'dash' ? 200 * this.state.player.facing : 0),
                vy: (Math.random() - 0.5) * 300 - (type === 'jump' ? 150 : 0),
                life: 0.6,
                maxLife: 0.6,
                color: color || '#58a6ff',
                size: Math.random() * 5 + 2,
                type
            });
        }
    }

    handleCollisions() {
        const p = this.state.player;
        
        // Bullet-Enemy
        this.state.entities.bullets.forEach((b, bi) => {
            this.state.entities.enemies.forEach((e, ei) => {
                if (Math.hypot(b.x - e.x, b.y - e.y) < e.size / 2 + 6) {
                    e.health--;
                    b.pierce++;
                    if (b.pierce > 2 || e.health <= 0) {
                        this.state.entities.bullets.splice(bi, 1);
                        if (e.health <= 0) {
                            this.state.entities.enemies.splice(ei, 1);
                            this.state.knowledge += 25;
                            this.createParticles(e.x, e.y, 'explode', '#58a6ff', 20);
                        }
                    }
                    this.state.knowledge += 10;
                }
            });
        });
        
        // Player-Enemy
        this.state.entities.enemies.forEach(e => {
            if (Math.hypot(p.x - e.x, p.y - e.y) < 35 && p.shieldActive <= 0) {
                this.state.health -= 25;
                this.cameraShake(15);
                this.screenFlash('#ef4444', 0.4);
            }
        });
        
        // Knowledge collection
        this.state.entities.knowledgeOrbs.forEach((orb, i) => {
            if (Math.hypot(p.x - orb.x, p.y - orb.y) < 40) {
                this.state.knowledge += 100;
                this.state.entities.knowledgeOrbs.splice(i, 1);
                this.screenFlash('#fbbf24', 0.3);
            }
        });
    }

    updateCamera(dt) {
        const p = this.state.player;
        this.state.camera.targetX = p.x - this.canvas.width / 2;
        this.state.camera.targetY = p.y - this.canvas.height / 2;
        
        this.state.camera.x = lerp(this.state.camera.x, this.state.camera.targetX, dt * 0.12);
        this.state.camera.y = lerp(this.state.camera.y, this.state.camera.targetY, dt * 0.12);
        this.state.camera.shake *= 0.92;
    }

    cameraShake(intensity) {
        this.state.camera.shake = intensity;
    }

    screenFlash(color, duration) {
        this.state.effects.screenFlash = duration;
        this.state.effects.color = color;
    }

    progressionSystem() {
        if (this.state.knowledge > this.state.level * 1200) {
            this.state.level++;
            if (this.state.level === 3) this.state.abilities.airDash = true;
            if (this.state.level === 5) this.state.abilities.shield = true;
        }
        
        if (this.state.entities.enemies.length === 0 && this.state.knowledge > this.state.wave * 800) {
            this.state.wave++;
        }
    }

    updateUI() {
        document.getElementById('health').textContent = `🧠 ${Math.max(0, this.state.health)}`;
        document.getElementById('knowledge').textContent = `⭐ ${this.state.knowledge}`;
        document.getElementById('level').textContent = `📚 ${this.state.level}`;
        document.getElementById('wave').textContent = `🌊 ${this.state.wave}`;
    }

    cleanupEntities() {
        this.state.entities.bullets = this.state.entities.bullets.filter(b => 
            b.life > 0 && b.x > this.state.camera.x - 100 && b.x < this.state.camera.x + this.canvas.width + 100);
        this.state.entities.enemies = this.state.entities.enemies.filter(e => 
            e.x > this.state.camera.x - 200 && e.health > 0);
        this.state.entities.particles = this.state.entities.particles.filter(p => p.life > 0);
    }

    updateEffects(dt) {
        if (this.state.effects.screenFlash > 0) {
            this.state.effects.screenFlash -= dt;
        }
        this.state.entities.particles.forEach(p => {
            p.x += p.vx * dt;
            p.y += p.vy * dt;
            p.vy += 150 * dt;
            p.life -= dt;
            p.vx *= 0.98;
        });
        this.state.player.shieldActive = Math.max(0, this.state.player.shieldActive - dt);
    }

    render() {
        // Background gradient
        const gradient = this.ctx.createLinearGradient(0, 0, 0, this.canvas.height);
        gradient.addColorStop(0, '#0d1117');
        gradient.addColorStop(0.4, '#21262d');
        gradient.addColorStop(1, '#161b22');
        this.ctx.fillStyle = gradient;
        this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
        
        // Screen flash effect
        if (this.state.effects.screenFlash > 0) {
            this.ctx.fillStyle = `rgba(${this.hexToRgb(this.state.effects.color).join(',')}, ${this.state.effects.screenFlash * 0.6})`;
            this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
        }
        
        this.ctx.save();
        this.ctx.translate(-this.state.camera.x + (Math.random() - 0.5) * this.state.camera.shake, 
                          -this.state.camera.y + (Math.random() - 0.5) * this.state.camera.shake);
        
        // Platforms (themed)
        this.state.entities.platforms.forEach(plat => {
            plat.pulse += 0.05;
            const hue = (plat.theme.charCodeAt(0) * 137.5) % 360;
            this.ctx.shadowColor = `hsl(${hue}, 70%, 60%)`;
            this.ctx.shadowBlur = 25 * (0.7 + Math.sin(plat.pulse) * 0.3);
            
            this.ctx.fillStyle = plat.theme === 'code' ? '#10b981' :
                               plat.theme === 'neural' ? '#8b5cf6' :
                               plat.theme === 'quantum' ? '#ec4899' :
                               plat.theme === 'matrix' ? '#22c55e' : '#58a6ff';
            this.ctx.fillRect(plat.x, plat.y, plat.width, plat.height);
        });
        
        // Particles
        this.state.entities.particles.forEach(p => {
            this.ctx.save();
            this.ctx.globalAlpha = p.life / p.maxLife;
            this.ctx.shadowColor = p.color;
            this.ctx.shadowBlur = 12;
            this.ctx.fillStyle = p.color;
            this.ctx.fillRect(p.x, p.y, p.size, p.size);
            this.ctx.restore();
        });
        
        // Knowledge orbs
        this.state.entities.knowledgeOrbs.forEach(orb => {
            orb.pulse += 0.2;
            this.ctx.save();
            this.ctx.shadowColor = '#fbbf24';
            this.ctx.shadowBlur = 20 + Math.sin(orb.pulse) * 10;
            this.ctx.fillStyle = `hsl(45, 100%, ${50 + Math.sin(orb.pulse) * 20}%)`;
            this.ctx.beginPath();
            this.ctx.arc(orb.x, orb.y, 12, 0, Math.PI * 2);
            this.ctx.fill();
            this.ctx.restore();
            orb.x += orb.vx * 0.016;
            orb.y += Math.sin(Date.now() * 0.01 + orb.x) * 2;
        });
        
        // Enemies
        this.state.entities.enemies.forEach(e => {
            this.ctx.save();
            this.ctx.shadowColor = e.type === 'bug' ? '#ef4444' : 
                                  e.type === 'virus' ? '#f59e0b' :
                                  e.type === 'glitch' ? '#ec4899' : '#8b5cf6';
            this.ctx.shadowBlur = 18;
            this.ctx.fillStyle = e.health > 1 ? `rgba(255,255,255,0.3)` : this.ctx.shadowColor;
            this.ctx.fillRect(e.x - e.size/2, e.y - e.size/2, e.size, e.size);
            this.ctx.restore();
        });
        
        // Bullets
        this.state.entities.bullets.forEach(b => {
            this.ctx.shadowColor = '#58a6ff';
            this.ctx.shadowBlur = 15;
            this.ctx.fillStyle = b.type === 'query' ? '#ec4899' : '#58a6ff';
            this.ctx.fillRect(b.x - 4, b.y - 2, 8, 4);
        });
        
        // Player (Perplexity AI character)
        const p = this.state.player;
        this.ctx.save();
        this.ctx.shadowColor = '#58a6ff';
        this.ctx.shadowBlur = p.shieldActive > 0 ? 35 : 25;
        
        // Shield effect
        if (p.shieldActive > 0) {
            this.ctx.shadowColor = '#8b5cf6';
            this.ctx.shadowBlur = 45;
            this.ctx.strokeStyle = `rgba(139, 92, 246, ${p.shieldActive})`;
            this.ctx.lineWidth = 3;
            this.ctx.beginPath();
            this.ctx.arc(p.x + p.width/2, p.y + p.height/2, 25, 0, Math.PI * 2);
            this.ctx.stroke();
        }
        
        // Player body
        this.ctx.fillStyle = '#58a6ff';
        this.ctx.fillRect(p.x, p.y, p.width, p.height);
        
        // AI Core eyes
        this.ctx.fillStyle = p.shieldActive > 0 ? '#fbbf24' : '#ffffff';
        this.ctx.fillRect(p.x + 5 * p.facing, p.y + 8, 6, 6);
        this.ctx.fillRect(p.x + 17 * p.facing, p.y + 8, 6, 6);
        
        // Dash trail
        if (Math.abs(p.vx) > 350) {
            this.ctx.fillStyle = `rgba(88, 166, 255, ${0.4 - Math.abs(p.vx - 350) / 1000})`;
            this.ctx.fillRect(p.x - 15 * p.facing, p.y, 45, p.height);
        }
        
        this.ctx.restore();
        this.ctx.restore();
    }

    hexToRgb(hex) {
        const result = /^#?([a-fd]{2})([a-fd]{2})([a-fd]{2})$/i.exec(hex);
        return result ? [parseInt(result[1], 16), parseInt(result[2], 16), parseInt(result[3], 16)] : [0,0,0];
    }

    raycast(x, y, dx, dy, width, height) {
        for (let plat of this.state.entities.platforms) {
            if (x + width > plat.x && x < plat.x + plat.width &&
                y + height > plat.y && y < plat.y + plat.height) {
                return plat;
            }
        }
        return null;
    }

    gameLoop() {
        const now = performance.now();
        const dt = Math.min((now - this.lastTime) / 1000, 0.05);
        this.lastTime = now;
        
        this.update(dt);
        this.render();
        requestAnimationFrame(() => this.gameLoop());
    }
}

function lerp(a, b, t) {
    return a + (b - a) * t;
}

const game = new ThePerplexity();