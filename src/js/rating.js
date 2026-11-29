(function (root) {
  var PdEval = root.PdEval = root.PdEval || {};
  var Core = PdEval.Core;

  // Балл строки файла по критерию эталона (названия сравниваем после normalize)
  function scoreFor(row, criterion) {
    var want = Core.normalize(criterion.short);
    var keys = Object.keys(row.scores);
    for (var i = 0; i < keys.length; i++) {
      if (Core.normalize(keys[i]) === want) return row.scores[keys[i]];
    }
    return null;
  }

  function mostCommon(values) {
    var counts = {};
    var best = '';
    values.forEach(function (v) {
      if (!v) return;
      counts[v] = (counts[v] || 0) + 1;
      if (!best || counts[v] > counts[best]) best = v;
    });
    return best;
  }

  function collectWarnings(sheets, rows) {
    var warnings = [];
    var total = sheets.length;
    rows.forEach(function (row) {
      if (row.expertsCount < total) {
        warnings.push('Участника «' + row.fio + '» оценили ' + row.expertsCount + ' ' +
          Core.plural(row.expertsCount, 'эксперт', 'эксперта', 'экспертов') + ' из ' + total + '.');
      }
    });

    var byExpert = {};
    sheets.forEach(function (sheet) {
      var key = Core.normalize(sheet.expert);
      (byExpert[key] = byExpert[key] || { name: sheet.expert, files: [] }).files.push(sheet.file);
    });
    Object.keys(byExpert).forEach(function (key) {
      var item = byExpert[key];
      if (item.files.length > 1) {
        warnings.push('Эксперт «' + item.name + '» указан в нескольких файлах: ' + item.files.join(', ') + '.');
      }
    });

    var titles = {};
    sheets.forEach(function (sheet) {
      var key = Core.normalize(sheet.title);
      if (key && !titles[key]) titles[key] = sheet.title;
    });
    var titleList = Object.keys(titles).map(function (k) { return '«' + titles[k] + '»'; });
    if (titleList.length > 1) {
      warnings.push('В файлах указаны разные мероприятия: ' + titleList.join(', ') + '.');
    }
    return warnings;
  }

  // sheets: результаты parseExpertSheet без ошибок, criteria: эталонный набор (по умолчанию из первого файла)
  function calculateRating(sheets, criteria) {
    criteria = criteria || (sheets[0] ? sheets[0].criteria : []);
    var experts = sheets.map(function (sheet, i) {
      return { name: sheet.expert, file: sheet.file, index: i + 1 };
    });
    var byKey = {};
    var rows = [];

    sheets.forEach(function (sheet, i) {
      sheet.rows.forEach(function (src) {
        var row = byKey[src.key];
        if (!row) {
          row = byKey[src.key] = { key: src.key, fio: '', team: '', topic: '', marks: [], advice: [], internal: [] };
          rows.push(row);
        }
        // ФИО, команду и тему показываем как в первом файле, где они не пустые
        if (!row.fio && src.fio) row.fio = src.fio;
        if (!row.team && src.team) row.team = src.team;
        if (!row.topic && src.topic) row.topic = src.topic;

        var scores = criteria.map(function (c) { return scoreFor(src, c); });
        row.marks.push({
          expert: sheet.expert,
          expertIndex: i + 1,
          file: sheet.file,
          scores: scores,
          sum: scores.reduce(function (s, v) { return s + (v || 0); }, 0)
        });
        if (src.advice) row.advice.push({ expert: sheet.expert, expertIndex: i + 1, text: src.advice });
        if (src.internal) row.internal.push({ expert: sheet.expert, expertIndex: i + 1, text: src.internal });
      });
    });

    rows.forEach(function (row) {
      row.expertsCount = row.marks.length;
      row.averages = criteria.map(function (c, ci) {
        var sum = row.marks.reduce(function (s, m) { return s + m.scores[ci]; }, 0);
        return sum / row.marks.length;
      });
      row.total = row.averages.reduce(function (s, v) { return s + v; }, 0);
    });

    rows.sort(function (a, b) {
      var diff = Core.round2(b.total) - Core.round2(a.total);
      if (diff !== 0) return diff;
      return a.fio.localeCompare(b.fio, 'ru');
    });

    // Одинаковый итог (до сотых) даёт одинаковое место: 1, 2, 2, 4
    rows.forEach(function (row, i) {
      var prev = rows[i - 1];
      row.place = prev && Core.round2(prev.total) === Core.round2(row.total) ? prev.place : i + 1;
    });

    return {
      criteria: criteria.map(function (c) { return { short: c.short, max: c.max }; }),
      maxTotal: criteria.reduce(function (s, c) { return s + c.max; }, 0),
      experts: experts,
      rows: rows,
      title: mostCommon(sheets.map(function (s) { return s.title; })),
      date: mostCommon(sheets.map(function (s) { return s.date; })),
      warnings: collectWarnings(sheets, rows)
    };
  }

  PdEval.Rating = { calculateRating: calculateRating };
})(globalThis);
