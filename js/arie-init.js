(function () {
  try {
    if (localStorage.getItem('n8iv_ga_opt_out') === '1') return;
  } catch (e) {}
  if (document.getElementById('arie-loader')) return;

  if (!window.n8iv) {
    window.n8iv = function (...args) { window.n8iv.q.push(args); };
    window.n8iv.q = [];
  }

  var script = document.createElement('script');
  script.id = 'arie-loader';
  script.async = true;
  script.src = 'https://arie-command-center.vercel.app/n8iv-t.js';
  script.dataset.site = 'n8iv_main';
  script.dataset.endpoint = 'https://arie-command-center.vercel.app/api/collect';
  document.head.appendChild(script);
})();
