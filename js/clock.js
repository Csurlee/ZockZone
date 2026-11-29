// 🕒 Uhr in der Kopfleiste – zeigt immer die deutsche Zeit (Europe/Berlin)
(function () {
  var el = document.getElementById('zzClockTime');
  if (!el) return;
  var fmt = new Intl.DateTimeFormat('de-DE', {
    timeZone: 'Europe/Berlin',
    hour: '2-digit', minute: '2-digit', second: '2-digit'
  });
  function tick() { el.textContent = fmt.format(new Date()); }
  tick();
  setInterval(tick, 1000);
})();
