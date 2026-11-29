// 🕒 Uhr in der Kopfleiste – Land wählbar (Standard: Deutschland)
(function () {
  // Land-Kürzel → Zeitzone
  var LAENDER = {
    DE: 'Europe/Berlin', AT: 'Europe/Vienna', CH: 'Europe/Zurich', GB: 'Europe/London',
    FR: 'Europe/Paris', ES: 'Europe/Madrid', PT: 'Europe/Lisbon', IT: 'Europe/Rome',
    NL: 'Europe/Amsterdam', BE: 'Europe/Brussels', PL: 'Europe/Warsaw', CZ: 'Europe/Prague',
    HU: 'Europe/Budapest', HR: 'Europe/Zagreb', RO: 'Europe/Bucharest', GR: 'Europe/Athens',
    SE: 'Europe/Stockholm', NO: 'Europe/Oslo', DK: 'Europe/Copenhagen', FI: 'Europe/Helsinki',
    IS: 'Atlantic/Reykjavik', IE: 'Europe/Dublin', UA: 'Europe/Kyiv', TR: 'Europe/Istanbul',
    RU: 'Europe/Moscow', EG: 'Africa/Cairo', ZA: 'Africa/Johannesburg', NG: 'Africa/Lagos',
    KE: 'Africa/Nairobi', MA: 'Africa/Casablanca', AE: 'Asia/Dubai', SA: 'Asia/Riyadh',
    IL: 'Asia/Jerusalem', IN: 'Asia/Kolkata', PK: 'Asia/Karachi', TH: 'Asia/Bangkok',
    VN: 'Asia/Ho_Chi_Minh', ID: 'Asia/Jakarta', PH: 'Asia/Manila', CN: 'Asia/Shanghai',
    KR: 'Asia/Seoul', JP: 'Asia/Tokyo', AU: 'Australia/Sydney', NZ: 'Pacific/Auckland',
    US: 'America/New_York', CA: 'America/Toronto', MX: 'America/Mexico_City',
    BR: 'America/Sao_Paulo', AR: 'America/Argentina/Buenos_Aires', CL: 'America/Santiago',
    CO: 'America/Bogota', PE: 'America/Lima'
  };
  var KEY = 'zz_clock_tz';

  var btn = document.getElementById('zzClock');
  var timeEl = document.getElementById('zzClockTime');
  var flagEl = document.getElementById('zzClockFlag');
  var menu = document.getElementById('zzClockMenu');
  var search = document.getElementById('zzClockSearch');
  var list = document.getElementById('zzClockList');
  if (!btn || !timeEl) return;

  // Aus "DE" wird die Flagge 🇩🇪 (zwei Sonder-Buchstaben)
  function flagge(code) {
    return String.fromCodePoint.apply(null, code.split('').map(function (c) {
      return 0x1F1E6 + c.charCodeAt(0) - 65;
    }));
  }
  function sprache() { try { return localStorage.getItem('zz_lang') === 'en' ? 'en' : 'de'; } catch (e) { return 'de'; } }
  function landName(code) {
    try { return new Intl.DisplayNames([sprache()], { type: 'region' }).of(code); }
    catch (e) { return code; }
  }

  var land = localStorage.getItem(KEY);
  if (!LAENDER[land]) land = 'DE';
  var fmt;

  function setzeLand(code) {
    land = code;
    fmt = new Intl.DateTimeFormat('de-DE', {
      timeZone: LAENDER[code], hour: '2-digit', minute: '2-digit', second: '2-digit'
    });
    flagEl.textContent = flagge(code);
    btn.title = landName(code) + ' – ' + (sprache() === 'en' ? 'click to change country' : 'klicken, um das Land zu wechseln');
    tick();
  }
  function tick() { timeEl.textContent = fmt.format(new Date()); }

  function zeigeListe() {
    var such = search.value.trim().toLowerCase();
    var codes = Object.keys(LAENDER).sort(function (a, b) {
      return landName(a).localeCompare(landName(b), sprache());
    });
    list.innerHTML = '';
    codes.forEach(function (code) {
      var name = landName(code);
      if (such && name.toLowerCase().indexOf(such) === -1) return;
      var b = document.createElement('button');
      b.type = 'button';
      if (code === land) b.className = 'active';
      var zeit = new Intl.DateTimeFormat('de-DE', { timeZone: LAENDER[code], hour: '2-digit', minute: '2-digit' }).format(new Date());
      b.innerHTML = '<span>' + flagge(code) + ' ' + name + '</span><span class="zz-clock-t">' + zeit + '</span>';
      b.onclick = function () {
        setzeLand(code);
        localStorage.setItem(KEY, code);
        menu.hidden = true;
      };
      list.appendChild(b);
    });
  }

  btn.addEventListener('click', function () {
    menu.hidden = !menu.hidden;
    if (!menu.hidden) {
      search.value = '';
      search.placeholder = sprache() === 'en' ? 'Search country…' : 'Land suchen…';
      zeigeListe();
      search.focus();
    }
  });
  search.addEventListener('input', zeigeListe);
  document.addEventListener('click', function (e) {
    if (!e.target.closest('#zzClockWrap')) menu.hidden = true;
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') menu.hidden = true;
  });

  setzeLand(land);
  setInterval(tick, 1000);
})();
