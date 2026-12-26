/* Builds the project cards, tabs and info panel from js/projects.js */
(function () {
  'use strict';
  var P = window.PROJECTS;
  var grid = document.getElementById('uavGrid'), tabs = document.getElementById('pvTabs'), info = document.getElementById('pvInfo');
  var UI = {
    uk: { more: 'Детальніше →', secret: 'Зазирнути →', specs: 'Характеристики', calc: 'Усі аеродинамічні розрахунки виконав я сам.' },
    en: { more: 'More info →', secret: 'Take a peek →', specs: 'Specifications', calc: 'I did all the aerodynamic calculations myself.' }
  };
  var lang = 'uk', current = P[0].id;

  function esc(t) { return String(t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function get(id) { return P.filter(function (p) { return p.id === id; })[0]; }

  function renderCards() {
    grid.innerHTML = P.map(function (p) {
      return '<article class="uav' + (p.secret ? ' secret' : '') + '" data-fx>' +
        '<div class="uav-thumb"><canvas data-thumb="' + p.id + '" aria-hidden="true"></canvas></div>' +
        '<div class="uav-meta"><span class="uid">' + p.code + '</span></div>' +
        '<h3>' + esc(p.name[lang]) + '</h3>' +
        '<p>' + esc(p.summary[lang]) + '</p>' +
        '<button class="btn sm" data-go="project" data-project="' + p.id + '" aria-label="' + esc(p.name[lang]) + '">' +
        (p.secret ? UI[lang].secret : UI[lang].more) + '</button></article>';
    }).join('');
  }
  function renderTabs() {
    tabs.innerHTML = P.map(function (p) {
      var on = p.id === current;
      return '<button role="tab" data-tab="' + p.id + '" aria-selected="' + on + '"><i>' + p.code + '</i>' + esc(p.name[lang]) + '</button>';
    }).join('');
  }
  function renderInfo() {
    var p = get(current);
    info.classList.toggle('secret', !!p.secret);
    info.innerHTML =
      '<p class="kicker">' + p.code + ' · ' + esc(p.type[lang]) + '</p>' +
      '<h2 class="prj-title">' + esc(p.name[lang]) + '</h2>' +
      '<p class="big">' + esc(p.summary[lang]) + '</p>' +
      p.body[lang].map(function (t) { return '<p>' + esc(t) + '</p>'; }).join('') +
      (p.calc ? '<p class="calc">' + UI[lang].calc + '</p>' : '') +
      '<table class="spec" data-fx><caption>' + UI[lang].specs + '</caption>' + p.specs.map(function (r) {
        var v = r[1] === 'secret' ? '<span class="redact"></span>' : r[1] === 'restricted' ? '<span class="restr">RESTRICTED</span>' : r[1] === null ? '—' : esc(typeof r[1] === 'object' ? r[1][lang] : r[1]);
        return '<tr><th scope="row">' + esc(r[0][lang]) + '</th><td>' + v + '</td></tr>';
      }).join('') + '</table>';
  }

  window.Catalog = {
    ids: P.map(function (p) { return p.id; }),
    get: get,
    current: function () { return current; },
    lang: function () { return lang; },
    render: function (l) { lang = l; renderCards(); renderTabs(); renderInfo(); },
    select: function (id) { if (!get(id)) return; current = id; renderTabs(); renderInfo(); }
  };
})();
