/**
 * PepsiCo / SAP Global Job Ticket parser.
 * Works in the browser and in Node. No dependencies.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.MaydayTicket = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function uniq(arr) {
    const out = [], seen = {};
    arr.forEach(x => { if (x && !seen[x]) { seen[x] = 1; out.push(x); } });
    return out;
  }
  function cleanLine(s) {
    return String(s || '').replace(/[|]+/g, ' ').replace(/[ \t]+/g, ' ').replace(/\s+,/g, ',').replace(/,(\S)/g, ', $1').trim();
  }
  function normalizeFloc(s) {
    if (!s) return '';
    const t = String(s).toUpperCase().replace(/[.\s]+/g, '-').replace(/-+/g, '-');
    const m = t.match(/PM-?GB-?(\d{4})-?P?(\d)-?(\d{2})-?(\d{2})-?(\d{2})/);
    return m ? 'PM-GB-' + m[1] + '-P' + m[2] + '-' + m[3] + '-' + m[4] + '-' + m[5] : '';
  }
  function fixEquipNo(n) {
    n = String(n || '').replace(/\D/g, '');
    if (n.length === 14 && n.indexOf('42') === 0) n = '12' + n.slice(2);
    return (n.length === 14 && n.indexOf('12') === 0) ? n : '';
  }
  function stationName(s) {
    const m = String(s || '').toUpperCase().match(/PACKING\s+STATION\s+(\d{1,2})/);
    return m ? 'PACKING STATION ' + String(m[1]).padStart(2, '0') : '';
  }
  function normalizeRevision(s) {
    const m = String(s || '').toUpperCase().match(/L\s*(\d)\s*\/\s*(\d)\s*\/?\s*WK\s*(\d{2})/);
    return m ? 'L' + m[1] + '/' + m[2] + 'WK' + m[3] : '';
  }
  function cleanDesc(s) {
    s = cleanLine(s).replace(/\bLO2\b/g, 'L02');
    s = s.replace(/\s+([;#])/g, '$1').replace(/([:#;])\s+/g, '$1');
    s = s.replace(/MACHINE\s*#/g, 'MACHINE #');
    // keep a comma before AUTO / INFD when missing
    s = s.replace(/(#\d)\s+(AUTO|INFD|PACKER)/g, '$1,$2');
    s = s.replace(/,\s*/g, ',').replace(/\s{2,}/g, ' ');
    return s.replace(/^[,;\s]+|[,;\s]+$/g, '');
  }
  function stitch(text) {
    // Join a work-order split across a line break: 4200142252\n3
    return String(text || '').replace(/(4200\d{6,7})[ \t]*[\n\r]+[ \t]*(\d)\b/g, '$1$2').replace(/preventi\s*tive/ig, 'Preventive');
  }

  function findWorkOrder(text) {
    const t = stitch(text);
    const hits = [];
    // Must be a standalone 11-digit number, not the prefix of a 14/15-digit equipment / item no.
    const re = /(?<!\d)(4200\d{7})(?!\d)/g;
    let m;
    while ((m = re.exec(t))) hits.push({ n: m[1], i: m.index });
    // Real PepsiCo WOs on these tickets start 42001… – drop 4200000… (misread 12… item numbers)
    const real = hits.filter(h => /^42001/.test(h.n));
    const use = real.length ? real : hits.filter(h => !/^420000/.test(h.n));
    if (!use.length) return '';
    const label = t.search(/w(?:or)?k\s*ord(?:er)?/i);
    if (label >= 0) {
      const after = use.filter(h => h.i >= label && h.i < label + 500);
      if (after.length) return after[0].n;
    }
    // A barcode on a ticket behind often appears first; prefer a later WO if present
    if (use.length > 1 && use[0].i < 80) return use[1].n;
    return use[0].n;
  }

  function findTask(text) {
    const longBlk = text.split(/header\s*long\s*text\s*:?/i)[1] || '';
    const longLine = longBlk.split(/\n/).map(cleanLine).filter(Boolean)[0] || '';
    const pat = /(\d{2}\s*DAY\s*[-–]\s*[A-Z]{2}\s*,\s*[^\n]{6,90})/i;
    const fromLong = longLine.match(pat);
    if (fromLong) return cleanLine(fromLong[1].replace(/\s+/g, ' ').replace(/DAY\s*-/i, 'DAY-'));
    const all = text.match(new RegExp(pat, 'ig')) || [];
    // Prefer the longest reasonably clean match (short text is often garbled)
    function tidyTask(s) {
      s = cleanLine(s.replace(/\s+/g, ' ').replace(/DAY\s*-/i, 'DAY-'));
      s = s.replace(/\s+[\d:;,.]+\s*$/, '').replace(/\s+[3;:]+\s*$/, '').trim();
      // Trailing lowercase junk (e.g. "MAINTAIN aan") is a bad OCR of a short code
      s = s.replace(/\s+MAINTAIN\s+[a-z]{1,4}$/i, ' MAINTAIN');
      return s.trim();
    }
    function score(s) {
      if (!s || !/DAY-[A-Z]{2},/i.test(s) || s.length > 100) return -1;
      const caps = (s.match(/\b[A-Z]{3,}\b/g) || []).length;
      const junk = (/[a-z]{3,}/.test(s.replace(/,/g, ' ')) ? -5 : 0) + (/\sMAINTAIN$/.test(s) ? -3 : 0);
      return caps * 2 + Math.min(s.length, 60) / 10 + junk;
    }
    // If short text is garbled, Header Long Text or "MAINTAIN SIAT" in the plan line often survives
    const planHint = (text.match(/MAINTAIN\s+([A-Z]{3,12})\b/) || [])[0] || '';
    const scored = all.map(tidyTask).map(s => {
      if (/\sMAINTAIN$/.test(s) && planHint) s = s.replace(/\sMAINTAIN$/, ' ' + planHint);
      return s;
    });
    scored.sort((a, b) => score(b) - score(a));
    const longT = fromLong ? tidyTask(fromLong[1]) : '';
    if (score(longT) >= score(scored[0] || '')) return longT || scored[0] || '';
    return scored[0] || longT || '';
  }

  function grabAfter(text, labels) {
    const re = new RegExp('(?:' + labels + ')\\s*:\\s*([^\\n]+)', 'i');
    const m = text.match(re);
    return m ? cleanLine(m[1]) : '';
  }

  function headerFields(text) {
    // Operation long text mentions "inspection" a lot – only read the order header
    text = (text.split(/object\s*list\s*details|operation\s*details/i)[0] || text);
    const revision = normalizeRevision(text) || normalizeRevision(grabAfter(text, 'revision'));
    const priority = (text.match(/priority\s*:?\s*(LOW|MEDIUM|HIGH|VERY\s*HIGH)/i) || [])[1];
    const workTypeCode = (text.match(/\b(ZGT\d)\b/) || [])[1] || '';
    const workTypeName = /preventive\s*maintenance\s*order/i.test(text) ? 'Preventive Maintenance Order'
      : /corrective/i.test(text) ? 'Corrective Maintenance Order' : '';
    const workType = [workTypeCode, workTypeName].filter(Boolean).join(' – ');
    const workCenter = (text.match(/\b(PLN[- ]?DAYS|CON[- ]?DAYS)\b/i) || [])[1];
    const start = (text.match(/basic\s*start\s*date\s*:?\s*(\d{1,2}\s+\w+\s+\d{4})/i) || [])[1] || '';
    const finish = (text.match(/basic\s*finish\s*date\s*:?\s*(\d{1,2}\s+\w+\s+\d{4})/i) || [])[1] || '';
    const anyDates = [...text.matchAll(/\b(\d{1,2}\s+(?:January|February|March|April|May|June|July|August|September|October|November|December)\s+\d{4})\b/ig)].map(x => x[1]);
    const activity = grabAfter(text, 'maint\\.?\\s*activity\\s*type|activity\\s*type');
    // Maintenance plan: 11-digit 1200008... plus trailing description up to Maintenance Item
    let plan = '', planDesc = '';
    const pm = text.match(/maintenance\s*plan\s*:?\s*(12\d{8,10})\s*([^\\n]*?)(?=maintenance\s*item|notification|master\s*warranty|$)/i);
    if (pm) { plan = pm[1]; planDesc = cleanLine(pm[2]).replace(/\s*maintenance item.*$/i, ''); }
    if (!plan) {
      const alt = text.match(/\b(120000\d{5})\s+([A-Z]{2,}[,\s][^\n]{8,80})/);
      if (alt) { plan = alt[1]; planDesc = cleanLine(alt[2]).replace(/\s*maintenance item.*$/i, ''); }
    }
    const item = (text.match(/maintenance\s*item\s*:?\s*((?:12|42)\d{11,13})/i) || [])[1] || '';
    const itemNo = item ? (item.indexOf('42') === 0 ? '12' + item.slice(2) : item) : '';
    const notif = (text.match(/notification\s*:?\s*(12\d{8,10})/i) || text.match(/\b(120014\d{5,7})\b/) || [])[1] || '';
    const sys = grabAfter(text, 'system\\s*condition');
    const sysClean = /not\s*in\s*operation/i.test(text) ? 'not in operation'
      : (sys && !/^n\/?a$/i.test(sys) && !/tech id|maintenance/i.test(sys) ? sys : '');
    return {
      revision: revision,
      workType: workType,
      workCenter: workCenter ? workCenter.toUpperCase().replace(/\s+/g, '-').replace(/^PLNDAYS$/, 'PLN-DAYS').replace(/^CONDAYS$/, 'CON-DAYS') : '',
      priority: priority ? priority.toUpperCase() : '',
      start: start || anyDates[0] || '', finish: finish || anyDates[1] || anyDates[0] || '',
      activity: activity && !/tech id|basic finish|component r$/i.test(activity) ? activity : (/component\s*replacement/i.test(text) ? 'Component Replacement' : (/inspection/i.test(text) && /cond/i.test(text) ? 'Inspection & Cond. Monitoring' : '')),
      plan: plan, planDesc: planDesc, item: itemNo, notification: notif,
      system: sysClean
    };
  }

  function formatExtra(h, asset) {
    const lines = [];
    function add(label, val) { if (val) lines.push(label + ': ' + val); }
    if (asset) {
      add('Functional Location', asset.floc);
      add('Equipment', asset.equipDesc);
    }
    add('Revision', h.revision);
    add('Work Type', h.workType);
    add('Work Center', h.workCenter);
    add('Priority', h.priority);
    add('Basic Start Date', h.start);
    add('Basic Finish Date', h.finish);
    add('Maint. Activity Type', h.activity);
    add('Maintenance Plan', [h.plan, h.planDesc].filter(Boolean).join(' '));
    add('Maintenance Item', h.item);
    add('Notification', h.notification);
    add('System Condition', h.system);
    return lines.join('\n');
  }

  function findFlocs(text) {
    const out = [];
    const re = /PM[-.\s]*GB[-.\s]*\d{4}[-.\sP]*\d[-.\s]*\d{2}[-.\s]*\d{2}[-.\s]*\d{2}/ig;
    let m;
    while ((m = re.exec(text))) {
      const floc = normalizeFloc(m[0]);
      if (!floc) continue;
      const after = text.slice(m.index, m.index + 80);
      out.push({ floc: floc, name: stationName(after) || stationName(text.slice(Math.max(0, m.index - 40), m.index + 120)), i: m.index });
    }
    return out;
  }

  function parseObjectList(block) {
    if (!block) return [];
    if (/no\s*objects?\s*found/i.test(block.slice(0, 280))) return [];
    const assets = [];
    // Pair each 14-digit equipment number with the nearest floc behind it and a description after it
    const re = /(?<!\d)(?:12|42)\d{12}(?!\d)/g;
    let m;
    const flocs = findFlocs(block);
    while ((m = re.exec(block))) {
      const motor = fixEquipNo(m[0]);
      if (!motor) continue;
      let floc = { floc: '', name: '' };
      for (let i = flocs.length - 1; i >= 0; i--) {
        if (flocs[i].i <= m.index) { floc = flocs[i]; break; }
      }
      let raw = block.slice(m.index + m[0].length, m.index + m[0].length + 120);
      raw = raw.replace(/functional\s*location[\s\S]*$/i, '').replace(/equipment\s*:?[\s\S]*$/i, '');
      const parts = raw.split(/\n/).map(cleanLine).filter(Boolean);
      let desc = parts[0] || '';
      if (parts[1] && /^(AUTO|INFD|PACKER|CSE|CONVR|PCKR|#\d)/i.test(parts[1])) desc = desc + ',' + parts[1];
      desc = cleanDesc(desc);
      if (desc.length < 5 || !/[A-Z]{3,}/.test(desc)) desc = '';
      assets.push({ floc: floc.floc, flocName: floc.name, motor: motor, equipDesc: desc });
    }
    // de-dupe by motor
    const seen = {}, uniqA = [];
    assets.forEach(a => { if (!seen[a.motor]) { seen[a.motor] = 1; uniqA.push(a); } });
    return uniqA;
  }

  function headerAsset(text) {
    // Only the header (before object list / operation details)
    const head = text.split(/object\s*list\s*details|operation\s*details/i)[0] || text;
    const flocs = findFlocs(head);
    const floc = flocs[0] || { floc: '', name: stationName(head) };
    const nums = [];
    const re = /(?<!\d)(?:12|42)\d{12}(?!\d)/g;
    let m;
    while ((m = re.exec(head))) {
      const n = fixEquipNo(m[0]);
      if (n) nums.push({ n: n, i: m.index, desc: cleanDesc(head.slice(m.index + m[0].length, m.index + m[0].length + 80).split(/\n/)[0]) });
    }
    // Equipment numbers are 14 digits; prefer one near "Equipment" or a description like PCKR:/SEALR:/CONVR:
    let pick = nums.find(x => /^(PCKR|SEALR|CONVR|CONV|CASE)/i.test(x.desc)) || nums[0];
    if (!pick) return floc.floc || floc.name ? { floc: floc.floc, flocName: floc.name, motor: '', equipDesc: '' } : null;
    let desc = pick.desc.replace(/order\s*header.*$/i, '').replace(/packing\s+station.*$/i, '');
    desc = cleanDesc(desc);
    if (desc.length < 5) desc = '';
    return { floc: floc.floc, flocName: floc.name, motor: pick.n, equipDesc: desc };
  }

  function parseJobTicket(text) {
    text = stitch(String(text || ''));
    const wo = findWorkOrder(text);
    const task = findTask(text);
    const h = headerFields(text);
    const parts = text.split(/object\s*list\s*details/i);
    const olBlock = parts.length > 1 ? parts[1].split(/operation\s*details/i)[0] : '';
    let assets = parseObjectList(olBlock);
    if (!assets.length) {
      const one = headerAsset(text);
      if (one) assets = [one];
    }
    // Shared extra without a specific asset (used on the confirm modal)
    const extraShared = formatExtra(h, null);
    assets = assets.map(a => Object.assign({}, a, { extra: formatExtra(h, a) }));
    return {
      wo: wo,
      task: task,
      assets: assets,
      header: h,
      extra: extraShared,
      ok: !!(wo && assets.length)
    };
  }

  return {
    parseJobTicket: parseJobTicket,
    formatExtra: formatExtra,
    normalizeFloc: normalizeFloc,
    fixEquipNo: fixEquipNo,
    normalizeRevision: normalizeRevision,
    stitch: stitch,
    findWorkOrder: findWorkOrder,
    findTask: findTask
  };
});
