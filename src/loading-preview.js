let pct = 40;
let playing = true;
let timeMode = 'auto';

const rangeEl = document.getElementById('range-pct');
const phaseEl = document.getElementById('lbl-phase');
const skyEl = document.getElementById('lbl-sky');
const playBtn = document.getElementById('btn-play');
const timeBtn = document.getElementById('btn-time-mode');
const themeBtn = document.getElementById('btn-theme');
const mobileBtn = document.getElementById('btn-mobile-sim');
const wrapEl = document.getElementById('gallery-wrap');

function isNightNow() {
    if (timeMode === 'day') return false;
    if (timeMode === 'night') return true;
    const h = new Date().getHours();
    return h < 6 || h >= 18;
}

function renderSkyMarkup(cx, cy, night) {
    if (night) {
        return `
        <g transform="translate(${cx}, ${cy})">
            <circle class="star-twinkle" cx="-34" cy="-6" r="1.3" fill="#fde68a"/>
            <circle class="star-twinkle" cx="-8" cy="-14" r="1.2" fill="#93c5fd"/>
            <circle class="star-twinkle" cx="26" cy="-10" r="1.4" fill="#fde68a"/>
            <circle class="star-twinkle" cx="38" cy="4" r="1.1" fill="#e2e8f0"/>
            <g class="celestial">
                <circle cx="0" cy="0" r="13" fill="#fde68a" opacity="0.15"/>
                <path d="M-2,-9 A9,9 0 1,0 9,2 A7.2,7.2 0 1,1 -2,-9 Z" fill="#fde68a"/>
            </g>
        </g>`;
    }
    return `
    <g transform="translate(${cx}, ${cy})">
        <g class="celestial">
            <circle cx="0" cy="0" r="15" fill="#fbbf24" opacity="0.2"/>
            <circle cx="0" cy="0" r="9.5" fill="#fbbf24"/>
        </g>
        <g class="bg-far" opacity="0.5">
            <path d="M-40,2 a7,7 0 0,1 12,-2 a9,9 0 0,1 16,1 a6,6 0 0,1 7,7 H-42 Z" fill="var(--surface-300)"/>
            <path d="M70,2 a7,7 0 0,1 12,-2 a9,9 0 0,1 16,1 a6,6 0 0,1 7,7 H68 Z" fill="var(--surface-300)"/>
        </g>
    </g>`;
}

function renderMountainsMarkup(cx, cy) {
    // Seamless 110px repeating tile scrolling right -> left
    return `
    <g transform="translate(${cx - 110}, ${cy})">
        <g class="bg-far" opacity="0.65">
            <path d="M0,0 L28,-32 L54,-6 L82,-36 L110,0 L138,-32 L164,-6 L192,-36 L220,0 L248,-32 L274,-6 L302,-36 L330,0 Z" fill="var(--surface-200)"/>
            <path d="M28,-32 L22,-25 L28,-27 L34,-25 Z M82,-36 L75,-28 L82,-30 L89,-28 Z M138,-32 L132,-25 L138,-27 L144,-25 Z M192,-36 L185,-28 L192,-30 L199,-28 Z M248,-32 L242,-25 L248,-27 L254,-25 Z M302,-36 L295,-28 L302,-30 L309,-28 Z" fill="#f8fafc" opacity="0.65"/>
        </g>
        <g class="bg-near" opacity="0.52">
            <path d="M0,0 L35,-20 L70,-4 L95,-22 L110,0 L145,-20 L180,-4 L205,-22 L220,0 L255,-20 L290,-4 L315,-22 L330,0 Z" fill="var(--surface-300)"/>
        </g>
    </g>`;
}

function singleSuitcase(bodyColor, stripeColor, isLarge, tx) {
    const w = isLarge ? 21 : 18;
    const h = isLarge ? 26 : 23;
    const rx = isLarge ? 5 : 4;
    const x = -w / 2;
    const y = -h - 4;
    return `
    <g transform="translate(${tx}, 0)">
        <ellipse cx="0" cy="0" rx="${isLarge ? 11 : 9.5}" ry="1.8" fill="var(--surface-400)" opacity="0.45"/>
        <path d="M-4.5,${y} L-4.5,${y - 6.5} L4.5,${y - 6.5} L4.5,${y}" fill="none" stroke="var(--surface-500)" stroke-width="2" stroke-linecap="round"/>
        <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${bodyColor}"/>
        <rect x="${x + 3.5}" y="${y + 4.5}" width="${w - 7}" height="3.6" rx="1.4" fill="${stripeColor}" opacity="0.92"/>
        <line x1="-3.5" y1="${y + 10.5}" x2="-3.5" y2="${y + h - 4}" stroke="var(--card-bg)" stroke-width="1.5" opacity="0.38"/>
        <line x1="3.5" y1="${y + 10.5}" x2="3.5" y2="${y + h - 4}" stroke="var(--card-bg)" stroke-width="1.5" opacity="0.38"/>
        <g class="wheel"><circle cx="-5.5" cy="-2.2" r="2.3" fill="var(--surface-900)"/><line x1="-5.5" y1="-3.7" x2="-5.5" y2="-0.7" stroke="var(--card-bg)" stroke-width="1.1"/></g>
        <g class="wheel"><circle cx="5.5" cy="-2.2" r="2.3" fill="var(--surface-900)"/><line x1="5.5" y1="-3.7" x2="5.5" y2="-0.7" stroke="var(--card-bg)" stroke-width="1.1"/></g>
    </g>`;
}

function duoWithContinuousSmoke(cx, cy, c1, s1, c2, s2) {
    return `
    <g transform="translate(${cx}, ${cy})">
        <g>
            <circle class="smoke-1" cx="-25" cy="-8" r="3.2" fill="var(--surface-400)" opacity="0.65"/>
            <circle class="smoke-2" cx="-28" cy="-14" r="2.5" fill="${c1}" opacity="0.55"/>
            <circle class="smoke-3" cx="-24" cy="-4" r="2.2" fill="${c2}" opacity="0.6"/>
            <line class="streak" x1="-34" y1="-19" x2="-24" y2="-19" stroke="${c1}" stroke-width="1.6" stroke-linecap="round"/>
            <line class="streak" x1="-32" y1="-12" x2="-23" y2="-12" stroke="${c2}" stroke-width="1.4" stroke-linecap="round"/>
        </g>
        ${singleSuitcase(c1, s1, true, -11)}
        ${singleSuitcase(c2, s2, false, 12)}
    </g>`;
}

function renderAllSkies() {
    const night = isNightNow();
    const hour = new Date().getHours();
    if (skyEl) {
        skyEl.textContent = night
            ? (timeMode === 'auto' ? `Ban đêm ☾ (${hour}h)` : 'Giả lập Ban đêm ☾')
            : (timeMode === 'auto' ? `Ban ngày ☀ (${hour}h)` : 'Giả lập Ban ngày ☀');
    }
    document.querySelectorAll('[data-sky]').forEach(el => {
        const [cx, cy] = (el.getAttribute('data-sky') || '130,36').split(',').map(Number);
        el.innerHTML = renderSkyMarkup(cx, cy, night);
    });
}

document.querySelectorAll('[data-mountains]').forEach(el => {
    const [cx, cy] = (el.getAttribute('data-mountains') || '130,80').split(',').map(Number);
    el.innerHTML = renderMountainsMarkup(cx, cy);
});

document.querySelectorAll('[data-duo]').forEach(el => {
    const [cx, cy] = (el.getAttribute('data-duo') || '130,80').split(',').map(Number);
    const c1 = el.getAttribute('data-c1') || '#3b82f6';
    const s1 = el.getAttribute('data-s1') || '#f59e0b';
    const c2 = el.getAttribute('data-c2') || '#34d399';
    const s2 = el.getAttribute('data-s2') || '#0f766e';
    el.innerHTML = duoWithContinuousSmoke(cx, cy, c1, s1, c2, s2);
});

renderAllSkies();

const RINGS = [
    { id: 'r1', len: 301.59 },
    { id: 'r2', len: 282.74 },
    { id: 'r3', len: 430.7 },
    { id: 'r4', len: 301.59 },
    { id: 'r5', len: 301.59 }
];

function updateAll(val) {
    pct = Math.max(0, Math.min(100, Math.round(Number(val) || 0)));
    if (rangeEl) rangeEl.value = String(pct);
    const ratio = pct / 100;
    RINGS.forEach(r => {
        document.getElementById(r.id)?.setAttribute('stroke-dashoffset', String((r.len * (1 - ratio)).toFixed(2)));
    });
    if (phaseEl) {
        phaseEl.textContent = pct >= 100
            ? 'Hoàn tất chuyến đi'
            : pct >= 50 ? 'Đang tối ưu lịch trình...' : 'Đang thu thập dữ liệu...';
    }
}

const previewTimer = setInterval(() => {
    if (!playing) return;
    updateAll(pct >= 100 ? 0 : pct + 1);
}, 55);
window.addEventListener('pagehide', () => clearInterval(previewTimer));

rangeEl?.addEventListener('input', e => {
    playing = false;
    if (playBtn) playBtn.textContent = 'Chạy tiếp';
    updateAll(e.target.value);
});
playBtn?.addEventListener('click', () => {
    playing = !playing;
    playBtn.textContent = playing ? 'Tạm dừng' : 'Chạy tiếp';
});
timeBtn?.addEventListener('click', () => {
    timeMode = timeMode === 'auto' ? 'day' : timeMode === 'day' ? 'night' : 'auto';
    timeBtn.textContent = timeMode === 'auto'
        ? 'Giờ máy (Tự động)'
        : timeMode === 'day' ? 'Chế độ: Ban ngày ☀' : 'Chế độ: Ban đêm ☾';
    renderAllSkies();
});
mobileBtn?.addEventListener('click', () => {
    const isMob = wrapEl?.classList.toggle('is-mobile-sim');
    if (mobileBtn) mobileBtn.textContent = isMob ? 'Xem khung Desktop' : 'Xem khung Mobile';
});
themeBtn?.addEventListener('click', () => {
    const next = document.body.dataset.colorScheme === 'dark' ? 'light' : 'dark';
    document.body.dataset.colorScheme = next;
    themeBtn.textContent = next === 'dark' ? 'Chế độ sáng' : 'Chế độ tối';
});

updateAll(40);
