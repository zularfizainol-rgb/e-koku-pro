export const GAS_SCRIPT_TEMPLATE = `/**
 * SISTEM e-KOKU PRO 2026 — ENJIN GOOGLE APPS SCRIPT (Code.gs)
 * Pangkalan Data: Google Sheets + Google Drive
 * Sokongan pengisian serentak ramai guru menggunakan LockService,
 * senarai unit dinamik sekolah (Unit_Kokurikulum), dan pengesanan fleksibel lajur Google Sheet.
 */

var DB_CONFIG = {
  SPREADSHEET_NAME: 'PANGKALAN_DATA_EKOKU_PRO_2026',
  DRIVE_FOLDER_NAME: 'ARKIB_FAIL_EKOKU_PRO_2026',
  SHEETS: {
    Unit_Kokurikulum: ['name', 'type'],
    Laporan_OPR: [
      'id', 'reportCategory', 'type', 'unit', 'week', 'date',
      'attendance', 'participantCount', 'achievement', 'pikebm', 'kbat',
      'title', 'summary', 'impact', 'teacher', 'status',
      'verifiedBy', 'verifiedDate', 'img1', 'img2', 'img3', 'img4', 'img5', 'img6', 'location',
      'administrator', 'objective', 'constraints'
    ],
    Takwim_Koku: ['id', 'date', 'title', 'cat', 'status', 'linkedId'],
    Silibus_Unit: ['unit', 'week', 'topic', 'skill', 'done', 'pdfUrl'],
    Carta_Unit: ['unit', 'fileUrl', 'fileName', 'updatedAt'],
    Ahli_Jawatan: ['studentId', 'noIc', 'name', 'tahun', 'kelas', 'unit', 'jawatan', 'skorJawatan', 'jantina', 'kategori'],
    Rekod_Kehadiran: ['unit', 'week', 'date', 'totalAhli', 'totalHadir', 'absentIds', 'absentNames'],
    Profil_Sekolah: ['schoolName', 'schoolCode', 'headmasterName', 'schoolLogo', 'ts25Logo'],
    Borang_Koku: ['id', 'code', 'title', 'category', 'description', 'fileUrl', 'fileName', 'fileType', 'updatedAt'],
    Takwim_Sukan: ['id', 'year', 'title', 'referenceNo', 'description', 'fileUrl', 'fileName', 'fileType', 'updatedAt'],
    Dokumen_Unit: ['id', 'unit', 'category', 'title', 'description', 'fileUrl', 'fileName', 'fileType', 'updatedAt']
  }
};

var DB_SCHEMA_VERSION = '2026_v2';

/**
 * Jalankan fungsi ini SEKALI di editor Apps Script (Run > setupDatabase)
 * untuk mencipta Google Sheet, semua helaian, dan folder Drive secara automatik.
 */
function setupDatabase() {
  var ss = getOrCreateSpreadsheet_(true);
  getOrCreateDriveFolder_();
  return {
    spreadsheetUrl: ss.getUrl(),
    spreadsheetId: ss.getId()
  };
}

function ensureSheetHeaders_(ss, name) {
  var headers = DB_CONFIG.SHEETS[name];
  if (!headers) return ss.getSheetByName(name);
  var sheet = ss.getSheetByName(name);
  if (!sheet) {
    sheet = ss.insertSheet(name);
    sheet.appendRow(headers);
    sheet.getRange(1, 1, 1, headers.length).setFontWeight('bold');
  } else if (sheet.getLastRow() === 0) {
    sheet.appendRow(headers);
    sheet.getRange(1, 1, 1, headers.length).setFontWeight('bold');
  } else {
    var lastCol = Math.max(sheet.getLastColumn(), 1);
    var existingHeaders = sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(function (h) {
      return String(h || '').trim();
    });
    for (var hIdx = 0; hIdx < headers.length; hIdx++) {
      if (existingHeaders.indexOf(headers[hIdx]) === -1) {
        var nextCol = existingHeaders.length + 1;
        sheet.getRange(1, nextCol).setValue(headers[hIdx]).setFontWeight('bold');
        existingHeaders.push(headers[hIdx]);
      }
    }
  }
  return sheet;
}

function getSheetOrCreate_(ss, name) {
  var sheet = ss.getSheetByName(name);
  if (sheet && sheet.getLastRow() > 0) return sheet;
  return ensureSheetHeaders_(ss, name);
}

function getOrCreateSpreadsheet_(forceVerifySchema) {
  var props = PropertiesService.getScriptProperties();
  var ssId = props.getProperty('SPREADSHEET_ID');
  var schemaVer = props.getProperty('SCHEMA_VER');
  var ss = null;

  if (ssId) {
    try {
      ss = SpreadsheetApp.openById(ssId);
      if (ss && !forceVerifySchema && schemaVer === DB_SCHEMA_VERSION) {
        return ss;
      }
    } catch (err) {
      ss = null;
    }
  }

  if (!ss) {
    var active = null;
    try {
      active = SpreadsheetApp.getActiveSpreadsheet();
    } catch (e) {
      active = null;
    }
    if (active) {
      ss = active;
    } else {
      var files = DriveApp.getFilesByName(DB_CONFIG.SPREADSHEET_NAME);
      if (files.hasNext()) {
        ss = SpreadsheetApp.open(files.next());
      } else {
        ss = SpreadsheetApp.create(DB_CONFIG.SPREADSHEET_NAME);
      }
    }
    props.setProperty('SPREADSHEET_ID', ss.getId());
  }

  var sheetNames = Object.keys(DB_CONFIG.SHEETS);
  for (var i = 0; i < sheetNames.length; i++) {
    ensureSheetHeaders_(ss, sheetNames[i]);
  }

  var defaultSheet = ss.getSheetByName('Sheet1');
  if (defaultSheet && ss.getSheets().length > 1 && defaultSheet.getLastRow() === 0) {
    ss.deleteSheet(defaultSheet);
  }

  props.setProperty('SCHEMA_VER', DB_SCHEMA_VERSION);
  return ss;
}

var _memoDriveFolder = null;

function getOrCreateDriveFolder_() {
  if (_memoDriveFolder) return _memoDriveFolder;
  var props = PropertiesService.getScriptProperties();
  var folderId = props.getProperty('DRIVE_FOLDER_ID');
  if (folderId) {
    try {
      _memoDriveFolder = DriveApp.getFolderById(folderId);
      return _memoDriveFolder;
    } catch (e) {}
  }
  var folders = DriveApp.getFoldersByName(DB_CONFIG.DRIVE_FOLDER_NAME);
  var folder = folders.hasNext()
    ? folders.next()
    : DriveApp.createFolder(DB_CONFIG.DRIVE_FOLDER_NAME);
  props.setProperty('DRIVE_FOLDER_ID', folder.getId());
  _memoDriveFolder = folder;
  return folder;
}

function saveBase64ToDrive_(dataUrl, fileName) {
  if (!dataUrl || String(dataUrl).indexOf('data:') !== 0) {
    return dataUrl ? String(dataUrl) : '';
  }
  var match = String(dataUrl).match(/^data:([^;]+);base64,(.+)$/);
  if (!match) return '';
  var mimeType = match[1];
  var bytes = Utilities.base64Decode(match[2]);
  var ext = mimeType.indexOf('pdf') !== -1 ? 'pdf' : mimeType.indexOf('png') !== -1 ? 'png' : 'jpg';
  var cleanName = String(fileName || 'fail').replace(/[^a-zA-Z0-9._-]/g, '_') + '.' + ext;
  var blob = Utilities.newBlob(bytes, mimeType, cleanName);
  var folder = getOrCreateDriveFolder_();
  var file = folder.createFile(blob);
  file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  if (ext === 'pdf') {
    return file.getUrl();
  }
  return 'https://drive.google.com/thumbnail?id=' + file.getId() + '&sz=w1200';
}

function normKey_(k) {
  return String(k || '').toLowerCase().replace(/[^a-z0-9]/g, '');
}

function pickField_(rowObj, keys) {
  for (var i = 0; i < keys.length; i++) {
    var k = keys[i];
    if (rowObj[k] !== undefined && rowObj[k] !== null && String(rowObj[k]).trim() !== '') {
      return String(rowObj[k]).trim();
    }
  }
  var normMap = {};
  var rawKeys = Object.keys(rowObj);
  for (var j = 0; j < rawKeys.length; j++) {
    normMap[normKey_(rawKeys[j])] = rowObj[rawKeys[j]];
  }
  for (var m = 0; m < keys.length; m++) {
    var nk = normKey_(keys[m]);
    if (normMap[nk] !== undefined && normMap[nk] !== null && String(normMap[nk]).trim() !== '') {
      return String(normMap[nk]).trim();
    }
  }
  return '';
}

function normalizeKategoriGas_(raw) {
  var c = String(raw || '').toLowerCase();
  if (!c) return '';
  if (c.indexOf('beruniform') !== -1 || c === 'pbb' || c === 'ub') return 'Unit Beruniform';
  if (c.indexOf('kelab') !== -1 || c.indexOf('persatuan') !== -1 || c === 'kp') return 'Kelab & Persatuan';
  if ((c.indexOf('sukan') !== -1 && c.indexOf('rumah') === -1) || c.indexOf('permainan') !== -1 || c === '1m1s' || c === 'sp') return 'Sukan & Permainan';
  if (c.indexOf('rumah') !== -1 || c === 'rs') return 'Rumah Sukan';
  return '';
}

function normalizeUnitKeyGas_(raw) {
  return String(raw || '').trim().replace(/\\s+/g, ' ').toLowerCase();
}

function resolveJantinaGas_(name, explicit) {
  var val = String(explicit || '').trim().toUpperCase();
  if (val === 'L' || val === 'LELAKI' || val === 'M') return 'L';
  if (val === 'P' || val === 'PEREMPUAN' || val === 'F') return 'P';
  var lower = String(name || '').toLowerCase();
  if (
    lower.indexOf(' binti ') !== -1 ||
    lower.indexOf(' bt ') !== -1 ||
    lower.indexOf(' a/p ') !== -1 ||
    lower.indexOf('nur') === 0 ||
    lower.indexOf('putri') === 0 ||
    lower.indexOf('siti') === 0 ||
    lower.indexOf('syafiqah') === 0 ||
    lower.indexOf('kavitha') === 0
  ) {
    return 'P';
  }
  return 'L';
}

function normalizeTahunGas_(raw, fallbackKelas) {
  var cleaned = String(raw || '').trim();
  if (cleaned) {
    if (/^[1-6]$/.test(cleaned)) return 'Tahun ' + cleaned;
    var match = cleaned.match(/^(?:d|t|tahun|darjah)?\\s*([1-6])(?:\\b|[a-z])/i);
    if (match) return 'Tahun ' + match[1];
    return cleaned;
  }
  var km = String(fallbackKelas || '').trim().match(/^(?:d|t|tahun|darjah)?\\s*([1-6])(?:\\b|[a-z])/i);
  if (km) return 'Tahun ' + km[1];
  return 'Tahun 4';
}

function cleanIdOrIcGas_(val) {
  if (val === undefined || val === null || val === '') return '';
  if (typeof val === 'number') {
    return isFinite(val) ? String(Math.round(val)) : '';
  }
  return String(val).replace(/[-\\s]/g, '').trim();
}

function getSheetHeaders_(sheet, fallbackHeaders) {
  if (!sheet || sheet.getLastRow() === 0 || sheet.getLastColumn() === 0) {
    return fallbackHeaders.slice();
  }
  var headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0].map(function (h) {
    return String(h || '').trim();
  });
  return headers.some(function (h) { return Boolean(h); }) ? headers : fallbackHeaders.slice();
}

function upsertUnitsInSheet_(ss, items) {
  if (!items || items.length === 0) return;
  var uSheet = ss.getSheetByName('Unit_Kokurikulum');
  var headers = getSheetHeaders_(uSheet, DB_CONFIG.SHEETS.Unit_Kokurikulum);
  var existing = readSheetRows_(ss, 'Unit_Kokurikulum');
  var map = {};
  var list = [];
  for (var i = 0; i < existing.length; i++) {
    var eName = pickField_(existing[i], ['name', 'namaUnit', 'unit']).replace(/\\s+/g, ' ');
    var eType = normalizeKategoriGas_(pickField_(existing[i], ['type', 'kategori', 'kategoriUnit', 'jenis']));
    if (eName && eType) {
      var key = normalizeUnitKeyGas_(eName);
      if (map[key] === undefined) {
        map[key] = list.length;
        list.push({ name: eName, type: eType });
      }
    }
  }
  var changed = false;
  for (var j = 0; j < items.length; j++) {
    var nName = String((items[j] && items[j].name) || '').trim().replace(/\\s+/g, ' ');
    var nType = normalizeKategoriGas_(items[j] && items[j].type);
    if (!nName || !nType) continue;
    if (nName === 'Semua Unit (Perhimpunan Sekolah)' || nName.toLowerCase() === 'belum didaftar' || nName.toLowerCase().indexOf('peringkat ') === 0) continue;
    var nKey = normalizeUnitKeyGas_(nName);
    if (map[nKey] !== undefined) {
      if (list[map[nKey]].type !== nType || list[map[nKey]].name !== nName) {
        list[map[nKey]] = { name: nName, type: nType };
        changed = true;
      }
    } else {
      map[nKey] = list.length;
      list.push({ name: nName, type: nType });
      changed = true;
    }
  }
  if (!changed && existing.length === list.length) return;
  if (uSheet.getLastRow() > 1) {
    uSheet.getRange(2, 1, uSheet.getLastRow() - 1, Math.max(headers.length, uSheet.getLastColumn())).clearContent();
  }
  if (list.length > 0) {
    var matrix = list.map(function (obj) { return writeRowByHeaders_(headers, obj); });
    uSheet.getRange(2, 1, matrix.length, headers.length).setValues(matrix);
  }
}

function replaceUnitInSheetCells_(ss, sheetName, fallbackHeaders, oldKey, newName, categoryHeader, newCategory, skipPertandingan) {
  var sheet = ss.getSheetByName(sheetName);
  if (!sheet || sheet.getLastRow() < 2) return;
  var headers = getSheetHeaders_(sheet, fallbackHeaders);
  var unitColIdx = headers.indexOf('unit');
  if (unitColIdx === -1) return;
  var catColIdx = categoryHeader ? headers.indexOf(categoryHeader) : -1;
  var repCatColIdx = skipPertandingan ? headers.indexOf('reportCategory') : -1;
  var values = sheet.getDataRange().getValues();
  for (var r = 1; r < values.length; r++) {
    if (normalizeUnitKeyGas_(values[r][unitColIdx]) !== oldKey) continue;
    if (repCatColIdx !== -1 && String(values[r][repCatColIdx] || '') === 'Laporan Pertandingan / Program') {
      continue;
    }
    sheet.getRange(r + 1, unitColIdx + 1).setValue(newName);
    if (catColIdx !== -1 && newCategory) {
      sheet.getRange(r + 1, catColIdx + 1).setValue(newCategory);
    }
  }
}

function readSheetRows_(ss, sheetName) {
  var sheet = ss.getSheetByName(sheetName);
  if (!sheet || sheet.getLastRow() < 2) return [];
  var values = sheet.getDataRange().getValues();
  var headers = values[0].map(function (h) { return String(h || '').trim(); });
  var rows = [];
  for (var r = 1; r < values.length; r++) {
    var row = values[r];
    var isEmpty = row.every(function (cell) { return cell === '' || cell === null; });
    if (isEmpty) continue;
    var obj = {};
    for (var c = 0; c < headers.length; c++) {
      var val = row[c];
      if (val instanceof Date) {
        val = Utilities.formatDate(val, Session.getScriptTimeZone(), 'yyyy-MM-dd');
      }
      if (headers[c]) obj[headers[c]] = val;
    }
    rows.push(obj);
  }
  return rows;
}

function writeRowByHeaders_(headers, obj) {
  return headers.map(function (h) {
    return obj[h] !== undefined && obj[h] !== null ? obj[h] : '';
  });
}

function jsonOut_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function dedupeUnitsList_(rawUnits) {
  var seen = {};
  var out = [];
  for (var i = 0; i < rawUnits.length; i++) {
    var u = rawUnits[i] || {};
    var name = String(u.name || '').trim().replace(/\\s+/g, ' ');
    var type = normalizeKategoriGas_(u.type) || 'Kelab & Persatuan';
    if (!name) continue;
    var k = normalizeUnitKeyGas_(name);
    if (seen[k] === undefined) {
      seen[k] = out.length;
      out.push({ name: name, type: type });
    } else {
      out[seen[k]] = { name: name, type: type };
    }
  }
  return out;
}

function dedupeAhliRows_(rawRows) {
  var expanded = [];
  var idAliasMap = {};
  for (var ai = 0; ai < rawRows.length; ai++) {
    var a = rawRows[ai] || {};
    var sNoIc = cleanIdOrIcGas_(pickField_(a, ['noIc', 'ic', 'nokp', 'nokadpengenalan', 'kadpengenalan', 'mykid', 'nomykid']));
    var rawSid = cleanIdOrIcGas_(pickField_(a, ['studentId', 'idMurid', 'noApdm', 'apdm', 'id']));
    var sId = sNoIc || rawSid;
    var resolvedIc = sNoIc || rawSid;
    if (rawSid && sId && rawSid.toLowerCase() !== sId.toLowerCase()) {
      idAliasMap[rawSid.toLowerCase()] = sId;
    }
    var sName = pickField_(a, ['name', 'namaMurid', 'namaPenuh', 'nama']).replace(/\\s+/g, ' ');
    var sKelas = pickField_(a, ['kelas', 'class', 'namakelas']);
    var sTahun = normalizeTahunGas_(pickField_(a, ['tahun', 'aliran', 'darjah', 'tingkatan']), sKelas);
    var sJantina = pickField_(a, ['jantina', 'gender']);
    var singleUnit = pickField_(a, ['unit', 'unitKokurikulum', 'namaUnit', 'subunit']).replace(/\\s+/g, ' ');
    var rawSkor = Number(pickField_(a, ['skorJawatan', 'skor']) || a.skorJawatan || 4);
    if (singleUnit) {
      var singleJawatan = pickField_(a, ['jawatan', 'jawatanUnit']).trim();
      var cleanSingleJ = (!singleJawatan || singleJawatan === '-') ? 'Ahli Aktif' : singleJawatan;
      var cleanSingleSkor = cleanSingleJ === 'Ahli Aktif' && (!pickField_(a, ['skorJawatan', 'skor']) || Number(rawSkor) === 2) ? 4 : (isFinite(rawSkor) && rawSkor > 0 ? rawSkor : 4);
      expanded.push({
        studentId: sId,
        noIc: resolvedIc,
        name: sName,
        tahun: sTahun,
        kelas: sKelas,
        kategori: normalizeKategoriGas_(pickField_(a, ['kategori', 'kategoriUnit', 'unitUtama', 'jenis'])) || '',
        unit: singleUnit,
        jawatan: cleanSingleJ,
        skorJawatan: cleanSingleSkor,
        jantina: sJantina || ''
      });
    } else {
      var pairs = [
        { cat: 'Unit Beruniform', uKeys: ['unitBeruniform', 'beruniform', 'badanBeruniform', 'pbb'], jKeys: ['jawatanBeruniform', 'jawatanPbb'] },
        { cat: 'Kelab & Persatuan', uKeys: ['kelabPersatuan', 'kelabDanPersatuan', 'kelab', 'persatuan'], jKeys: ['jawatanKelab', 'jawatanPersatuan'] },
        { cat: 'Sukan & Permainan', uKeys: ['sukanPermainan', 'sukanDanPermainan', 'sukan', 'permainan'], jKeys: ['jawatanSukan', 'jawatanPermainan'] },
        { cat: 'Rumah Sukan', uKeys: ['rumahSukan', 'rumah'], jKeys: ['jawatanRumahSukan', 'jawatanRumah'] }
      ];
      for (var pi = 0; pi < pairs.length; pi++) {
        var uVal = pickField_(a, pairs[pi].uKeys).replace(/\\s+/g, ' ');
        if (uVal) {
          var pairJ = pickField_(a, pairs[pi].jKeys).trim();
          var cleanPairJ = (!pairJ || pairJ === '-') ? 'Ahli Aktif' : pairJ;
          expanded.push({
            studentId: sId,
            noIc: resolvedIc,
            name: sName,
            tahun: sTahun,
            kelas: sKelas,
            kategori: pairs[pi].cat,
            unit: uVal,
            jawatan: cleanPairJ,
            skorJawatan: cleanPairJ === 'Ahli Aktif' ? 4 : (isFinite(rawSkor) && rawSkor > 0 ? rawSkor : 4),
            jantina: sJantina || ''
          });
        }
      }
    }
  }

  // Recover leading zeroes dropped by spreadsheet numeric cells (11 digits -> '0' + 11 digits)
  var zeroPrefixedTwelve = {};
  for (var zi = 0; zi < expanded.length; zi++) {
    var zCand = expanded[zi].noIc || expanded[zi].studentId;
    if (/^0\\d{11}$/.test(zCand)) {
      zeroPrefixedTwelve[zCand] = true;
    }
  }

  // Also map synthetic M... IDs to real ICs when matching same student + unit
  var realIdBySignature = {};
  for (var si = 0; si < expanded.length; si++) {
    var sRec = expanded[si];
    var candId = sRec.noIc || sRec.studentId;
    if (/^\\d{11}$/.test(candId) && zeroPrefixedTwelve['0' + candId]) {
      idAliasMap[candId.toLowerCase()] = '0' + candId;
      candId = '0' + candId;
      sRec.studentId = candId;
      sRec.noIc = candId;
    }
    if (candId && !/^M[0-9A-Z]{6,8}$/i.test(candId) && sRec.name && sRec.unit) {
      var sig = sRec.name.toLowerCase() + '|' + sRec.tahun.toLowerCase() + '|' + sRec.kelas.toLowerCase() + '|' + normalizeUnitKeyGas_(sRec.unit);
      realIdBySignature[sig] = candId;
    }
  }

  var deduped = [];
  var seenMap = {};
  for (var di = 0; di < expanded.length; di++) {
    var item = expanded[di];
    var curId = item.noIc || item.studentId;
    if (curId && /^M[0-9A-Z]{6,8}$/i.test(curId) && item.name && item.unit) {
      var dSig = item.name.toLowerCase() + '|' + item.tahun.toLowerCase() + '|' + item.kelas.toLowerCase() + '|' + normalizeUnitKeyGas_(item.unit);
      if (realIdBySignature[dSig]) {
        idAliasMap[curId.toLowerCase()] = realIdBySignature[dSig];
        curId = realIdBySignature[dSig];
      }
    }
    if (!curId && !item.name) continue;
    var fallbackSig = !curId && item.name
      ? 'nonic_' + item.name.toLowerCase() + '_' + item.tahun.toLowerCase() + '_' + item.kelas.toLowerCase()
      : '';
    var finalId = curId || fallbackSig;
    var uKey = normalizeUnitKeyGas_(item.unit);
    if (!uKey) continue;

    var dedupeKey = finalId.toLowerCase() + '||' + uKey;
    var cleanRow = {
      studentId: finalId,
      noIc: curId || '',
      name: item.name,
      tahun: item.tahun,
      kelas: item.kelas,
      unit: item.unit,
      jawatan: item.jawatan || 'Ahli Aktif',
      skorJawatan: Number(item.skorJawatan || 4),
      jantina: item.jantina || '',
      kategori: item.kategori || ''
    };
    if (seenMap[dedupeKey] !== undefined) {
      var prev = deduped[seenMap[dedupeKey]];
      var nextSkor = Number(cleanRow.skorJawatan || 4);
      var prevSkor = Number(prev.skorJawatan || 4);
      var useNextJ = nextSkor > prevSkor || (nextSkor === prevSkor && cleanRow.jawatan && cleanRow.jawatan !== 'Ahli Biasa' && cleanRow.jawatan !== 'Ahli Aktif');
      deduped[seenMap[dedupeKey]] = {
        studentId: cleanRow.studentId || prev.studentId,
        noIc: cleanRow.noIc || prev.noIc,
        name: cleanRow.name || prev.name,
        tahun: cleanRow.tahun || prev.tahun,
        kelas: cleanRow.kelas || prev.kelas,
        unit: cleanRow.unit || prev.unit,
        jawatan: useNextJ ? cleanRow.jawatan : (prev.jawatan || cleanRow.jawatan),
        skorJawatan: Math.max(nextSkor, prevSkor),
        jantina: cleanRow.jantina || prev.jantina,
        kategori: cleanRow.kategori || prev.kategori
      };
    } else {
      seenMap[dedupeKey] = deduped.length;
      deduped.push(cleanRow);
    }
  }
  return { rows: deduped, idAliasMap: idAliasMap, expandedCount: expanded.length };
}

function dedupeKehadiranRows_(rawRows, idAliasMap) {
  var zeroPrefixed = {};
  var keys = Object.keys(idAliasMap || {});
  for (var ki = 0; ki < keys.length; ki++) {
    var v = idAliasMap[keys[ki]];
    if (/^0\\d{11}$/.test(v)) zeroPrefixed[v] = true;
  }
  var seen = {};
  var out = [];
  for (var i = 0; i < rawRows.length; i++) {
    var k = rawRows[i] || {};
    var uName = pickField_(k, ['unit', 'namaUnit', 'unitKokurikulum']).replace(/\\s+/g, ' ');
    var wk = pickField_(k, ['week', 'minggu']);
    if (!uName || !wk) continue;
    var rawAbsent = pickField_(k, ['absentIds', 'tidakHadirIds']);
    var ids = String(rawAbsent || '').split(',').map(function (x) {
      var norm = cleanIdOrIcGas_(x);
      if (/^\\d{11}$/.test(norm) && zeroPrefixed['0' + norm]) norm = '0' + norm;
      return (idAliasMap && idAliasMap[norm.toLowerCase()]) || norm;
    }).filter(Boolean);
    var rec = {
      unit: uName,
      week: wk,
      date: pickField_(k, ['date', 'tarikh']),
      totalAhli: Number(pickField_(k, ['totalAhli', 'jumlahAhli']) || k.totalAhli || 0),
      totalHadir: Number(pickField_(k, ['totalHadir', 'jumlahHadir']) || k.totalHadir || 0),
      absentIds: ids,
      absentNames: pickField_(k, ['absentNames', 'muridTidakHadir'])
    };
    var dKey = normalizeUnitKeyGas_(uName) + '||' + wk.toLowerCase();
    if (seen[dKey] !== undefined) {
      out[seen[dKey]] = rec;
    } else {
      seen[dKey] = out.length;
      out.push(rec);
    }
  }
  return out;
}

function writeCleanAhliSheet_(ss, ahliRows) {
  var mSheet = ss.getSheetByName('Ahli_Jawatan');
  var mHeaders = getSheetHeaders_(mSheet, DB_CONFIG.SHEETS.Ahli_Jawatan);
  if (mSheet.getLastRow() > 1) {
    mSheet.getRange(2, 1, mSheet.getLastRow() - 1, Math.max(mHeaders.length, mSheet.getLastColumn())).clearContent();
  }
  if (ahliRows.length > 0) {
    var sidCol = mHeaders.indexOf('studentId') + 1;
    var icCol = mHeaders.indexOf('noIc') + 1;
    if (sidCol > 0) mSheet.getRange(2, sidCol, ahliRows.length, 1).setNumberFormat('@');
    if (icCol > 0) mSheet.getRange(2, icCol, ahliRows.length, 1).setNumberFormat('@');
    var mMatrix = ahliRows.map(function (obj) {
      return writeRowByHeaders_(mHeaders, {
        studentId: obj.studentId,
        noIc: obj.noIc || obj.studentId,
        name: obj.name,
        tahun: obj.tahun,
        kelas: obj.kelas,
        unit: obj.unit,
        jawatan: obj.jawatan,
        skorJawatan: obj.skorJawatan,
        jantina: obj.jantina || '',
        kategori: obj.kategori || ''
      });
    });
    mSheet.getRange(2, 1, mMatrix.length, mHeaders.length).setValues(mMatrix);
  }
}

function doGet() {
  try {
    var ss = getOrCreateSpreadsheet_();

    var units = dedupeUnitsList_(readSheetRows_(ss, 'Unit_Kokurikulum').map(function (u) {
      return {
        name: pickField_(u, ['name', 'namaUnit', 'unit']),
        type: normalizeKategoriGas_(pickField_(u, ['type', 'kategori', 'kategoriUnit', 'jenis'])) || 'Kelab & Persatuan'
      };
    }));

    var rawReports = readSheetRows_(ss, 'Laporan_OPR').map(function (r) {
      return {
        id: Number(r.id) || Date.now(),
        reportCategory: String(r.reportCategory || 'Laporan Perjumpaan Mingguan'),
        type: String(r.type || ''),
        unit: String(r.unit || ''),
        week: String(r.week || ''),
        date: String(r.date || ''),
        attendance: String(r.attendance || ''),
        location: r.location ? String(r.location) : undefined,
        administrator: r.administrator ? String(r.administrator) : undefined,
        objective: r.objective ? String(r.objective) : undefined,
        constraints: r.constraints ? String(r.constraints) : undefined,
        participantCount: r.participantCount ? String(r.participantCount) : undefined,
        achievement: r.achievement ? String(r.achievement) : undefined,
        pikebm: String(r.pikebm || ''),
        kbat: String(r.kbat || ''),
        title: String(r.title || ''),
        summary: String(r.summary || ''),
        impact: String(r.impact || ''),
        teacher: String(r.teacher || ''),
        status: String(r.status || 'Menunggu Pengesahan'),
        verifiedBy: String(r.verifiedBy || ''),
        verifiedDate: String(r.verifiedDate || ''),
        customImages: [
          String(r.img1 || ''), String(r.img2 || ''),
          String(r.img3 || ''), String(r.img4 || '')
        ]
      };
    }).sort(function (a, b) { return b.id - a.id; });

    var takwim = readSheetRows_(ss, 'Takwim_Koku').map(function (t) {
      return {
        id: Number(t.id) || undefined,
        date: String(t.date || ''),
        title: String(t.title || ''),
        cat: String(t.cat || ''),
        status: String(t.status || 'Dirancang'),
        linkedId: t.linkedId ? Number(t.linkedId) : null
      };
    }).sort(function (a, b) { return a.date.localeCompare(b.date); });

    var silibus = readSheetRows_(ss, 'Silibus_Unit').map(function (s) {
      return {
        unit: String(s.unit || ''),
        week: String(s.week || ''),
        topic: String(s.topic || ''),
        skill: String(s.skill || ''),
        done: s.done === true || String(s.done).toLowerCase() === 'true',
        pdfUrl: String(s.pdfUrl || '')
      };
    });

    var carta = readSheetRows_(ss, 'Carta_Unit').map(function (c) {
      return {
        unit: String(c.unit || ''),
        fileUrl: String(c.fileUrl || ''),
        fileName: String(c.fileName || ''),
        updatedAt: String(c.updatedAt || '')
      };
    });

    var ahliResult = dedupeAhliRows_(readSheetRows_(ss, 'Ahli_Jawatan'));
    var idAliasMap = ahliResult.idAliasMap;
    var ahli = ahliResult.rows.map(function (row) {
      return {
        studentId: row.studentId,
        noIc: row.noIc || undefined,
        name: row.name,
        tahun: row.tahun,
        kelas: row.kelas,
        kategori: row.kategori || undefined,
        unit: row.unit,
        jawatan: row.jawatan,
        skorJawatan: row.skorJawatan,
        jantina: row.jantina || undefined
      };
    });

    var unitSeen = {};
    for (var ui = 0; ui < units.length; ui++) {
      unitSeen[normalizeUnitKeyGas_(units[ui].name)] = true;
    }
    for (var au = 0; au < ahli.length; au++) {
      var auKey = normalizeUnitKeyGas_(ahli[au].unit);
      if (auKey && !unitSeen[auKey] && ahli[au].kategori) {
        unitSeen[auKey] = true;
        units.push({ name: ahli[au].unit, type: ahli[au].kategori });
      }
    }

    var kehadiran = dedupeKehadiranRows_(readSheetRows_(ss, 'Rekod_Kehadiran'), idAliasMap);

    function resolveDriveLogoToDataUrl_(val) {
      var s = String(val || '').trim();
      if (!s || s.indexOf('/uploads/') === 0) return '';
      if (s.indexOf('data:') === 0) return s;
      var m = s.match(/[?&]id=([a-zA-Z0-9_-]+)/) || s.match(/\\/(?:file\\/)?d\\/([a-zA-Z0-9_-]+)/);
      if (m && m[1]) {
        var cache = CacheService.getScriptCache();
        var cacheKey = 'logo_' + m[1];
        var cached = cache.get(cacheKey);
        if (cached) return cached;
        try {
          var file = DriveApp.getFileById(m[1]);
          var blob = file.getBlob();
          var bytes = blob.getBytes();
          if (bytes && bytes.length > 0 && bytes.length <= 250000) {
            var encoded = 'data:' + (blob.getContentType() || 'image/jpeg') + ';base64,' + Utilities.base64Encode(bytes);
            if (encoded.length <= 95000) {
              cache.put(cacheKey, encoded, 21600);
            }
            return encoded;
          }
        } catch (driveErr) {}
      }
      return s;
    }

    var profilRows = readSheetRows_(ss, 'Profil_Sekolah');
    var pRow0 = profilRows.length > 0 ? profilRows[profilRows.length - 1] : null;
    var pName = pRow0 ? pickField_(pRow0, ['schoolName', 'namaSekolah', 'sekolah']) : '';
    var pCode = pRow0 ? pickField_(pRow0, ['schoolCode', 'kodSekolah', 'kod']) : '';
    var pHeadmaster = pRow0 ? pickField_(pRow0, ['headmasterName', 'namaGuruBesar', 'guruBesar', 'gbName']) : '';
    var pSLogo = pRow0 ? resolveDriveLogoToDataUrl_(pickField_(pRow0, ['schoolLogo', 'logoSekolah'])) : '';
    var pTLogo = pRow0 ? resolveDriveLogoToDataUrl_(pickField_(pRow0, ['ts25Logo', 'logoTs25'])) : '';
    var schoolProfile = (pName || pCode || pHeadmaster || pSLogo || pTLogo) ? {
      schoolName: pName,
      schoolCode: pCode,
      headmasterName: pHeadmaster,
      schoolLogo: pSLogo,
      ts25Logo: pTLogo
    } : undefined;

    var regSettings = {
      isOpen: false,
      allowedStreams: ['Tahun 4'],
      lockAfterSubmit: true,
      allowRumahSukanEdit: true,
      note: '',
      unitRules: {}
    };
    var regSheet = ss.getSheetByName('Tetapan_Pendaftaran');
    if (regSheet && regSheet.getLastRow() >= 2) {
      var regRows = regSheet.getRange(2, 1, regSheet.getLastRow() - 1, 2).getValues();
      for (var ri = 0; ri < regRows.length; ri++) {
        if (String(regRows[ri][0] || '').trim() === 'registrationSettings' && regRows[ri][1]) {
          try {
            var parsedReg = JSON.parse(String(regRows[ri][1]));
            if (parsedReg && typeof parsedReg === 'object') {
              regSettings = {
                isOpen: Boolean(parsedReg.isOpen),
                allowedStreams: Array.isArray(parsedReg.allowedStreams) && parsedReg.allowedStreams.length > 0 ? parsedReg.allowedStreams : ['Tahun 4'],
                lockAfterSubmit: parsedReg.lockAfterSubmit !== false,
                allowRumahSukanEdit: Boolean(parsedReg.allowRumahSukanEdit),
                note: String(parsedReg.note || ''),
                unitRules: (parsedReg.unitRules && typeof parsedReg.unitRules === 'object') ? parsedReg.unitRules : {}
              };
            }
          } catch (regParseErr) {}
        }
      }
    }

    var borangRows = readSheetRows_(ss, 'Borang_Koku').map(function (b) {
      return {
        id: String(b.id || ''),
        code: b.code ? String(b.code) : undefined,
        title: String(b.title || ''),
        category: String(b.category || 'Lain-lain'),
        description: b.description ? String(b.description) : undefined,
        fileUrl: String(b.fileUrl || ''),
        fileName: String(b.fileName || 'Borang'),
        fileType: String(b.fileType || 'pdf') === 'image' ? 'image' : 'pdf',
        updatedAt: String(b.updatedAt || '')
      };
    }).filter(function (b) { return Boolean(b.id && b.title && b.fileUrl); });

    var takwimSukanRows = readSheetRows_(ss, 'Takwim_Sukan').map(function (t) {
      return {
        id: String(t.id || ''),
        year: Number(t.year || 0),
        title: String(t.title || ''),
        referenceNo: t.referenceNo ? String(t.referenceNo) : undefined,
        description: t.description ? String(t.description) : undefined,
        fileUrl: String(t.fileUrl || ''),
        fileName: String(t.fileName || 'Takwim_Sukan'),
        fileType: String(t.fileType || 'image') === 'pdf' ? 'pdf' : 'image',
        updatedAt: String(t.updatedAt || '')
      };
    }).filter(function (t) { return Boolean(t.id && t.title && t.fileUrl && t.year >= 2020); });

    var unitDocumentRows = readSheetRows_(ss, 'Dokumen_Unit').map(function (d) {
      return {
        id: String(d.id || ''),
        unit: String(d.unit || ''),
        category: String(d.category || 'minit'),
        title: String(d.title || ''),
        description: d.description ? String(d.description) : undefined,
        fileUrl: String(d.fileUrl || ''),
        fileName: String(d.fileName || 'Dokumen'),
        fileType: String(d.fileType || 'pdf') === 'image' ? 'image' : 'pdf',
        updatedAt: String(d.updatedAt || '')
      };
    }).filter(function (d) { return Boolean(d.id && d.unit && d.title && d.fileUrl); });

    return jsonOut_({
      status: 'success',
      adminAuthStatus: getAdminAuthStatusGas_(),
      schoolProfile: schoolProfile,
      registrationSettings: regSettings,
      units: units,
      reports: rawReports,
      takwim: takwim,
      takwimSukan: takwimSukanRows,
      silibus: silibus,
      carta: carta,
      ahli: ahli,
      kehadiran: kehadiran,
      borang: borangRows,
      unitDocuments: unitDocumentRows
    });
  } catch (err) {
    return jsonOut_({ status: 'error', message: String(err) });
  }
}

var ADMIN_HASH_PROP_ = 'GPK_ADMIN_HASH';
var ADMIN_TOKEN_PREFIX_ = 'EKOKU_ADMIN_TOK_';
var ADMIN_TOKEN_TTL_SEC_ = 21600; // 6 jam (had maksimum CacheService)
var ADMIN_ONLY_GAS_ACTIONS_ = {
  SAVE_UNIT: true,
  SAVE_UNITS: true,
  UPDATE_UNIT: true,
  DELETE_UNIT: true,
  CLEAR_UNITS: true,
  SAVE_SCHOOL_PROFILE: true,
  SAVE_MEMBER: true,
  SAVE_MEMBERS_BATCH: true,
  SET_DEFAULT_JAWATAN_AKTIF: true,
  SAVE_REGISTRATION_SETTINGS: true,
  SYNC_AND_CLEAN_DB: true,
  ADD_BORANG: true,
  DELETE_BORANG: true,
  CLEAR_ALL_DATA: true,
  DELETE_STUDENT: true,
  DELETE_MEMBER: true
};

function bytesToHexGas_(bytes) {
  var hex = '';
  for (var i = 0; i < bytes.length; i++) {
    var b = bytes[i];
    if (b < 0) b += 256;
    var s = b.toString(16);
    hex += s.length === 1 ? '0' + s : s;
  }
  return hex;
}

function timingSafeEqualGas_(a, b) {
  var sa = String(a || '');
  var sb = String(b || '');
  var len = Math.max(sa.length, sb.length);
  var diff = sa.length ^ sb.length;
  for (var i = 0; i < len; i++) {
    var ca = i < sa.length ? sa.charCodeAt(i) : 0;
    var cb = i < sb.length ? sb.charCodeAt(i) : 0;
    diff |= ca ^ cb;
  }
  return diff === 0;
}

function hashPinGas_(pin, salt) {
  var acc = String(salt) + ':' + String(pin);
  var digest = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, acc, Utilities.Charset.UTF_8);
  for (var i = 0; i < 600; i++) {
    digest = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, bytesToHexGas_(digest) + ':' + String(salt), Utilities.Charset.UTF_8);
  }
  return bytesToHexGas_(digest);
}

function getAdminAuthStatusGas_() {
  var stored = String(PropertiesService.getScriptProperties().getProperty(ADMIN_HASH_PROP_) || '');
  if (stored && stored.indexOf(':') > 0) {
    return { configured: true, source: 'gas' };
  }
  return { configured: false, source: 'none' };
}

function verifyAdminPinGas_(pin) {
  var stored = String(PropertiesService.getScriptProperties().getProperty(ADMIN_HASH_PROP_) || '');
  var sep = stored.indexOf(':');
  if (sep <= 0) return false;
  var salt = stored.substring(0, sep);
  var expected = stored.substring(sep + 1);
  return timingSafeEqualGas_(hashPinGas_(pin, salt), expected);
}

function issueAdminTokenGas_() {
  var tok = (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '');
  CacheService.getScriptCache().put(ADMIN_TOKEN_PREFIX_ + tok, '1', ADMIN_TOKEN_TTL_SEC_);
  return tok;
}

function isValidAdminTokenGas_(tok) {
  var clean = String(tok || '').trim();
  if (!clean) return false;
  return Boolean(CacheService.getScriptCache().get(ADMIN_TOKEN_PREFIX_ + clean));
}

function doPost(e) {
  var body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
  var action = body.action;
  var data = body.data || {};
  var adminToken = String(body.adminToken || '');

  if (action === 'ADMIN_STATUS') {
    return jsonOut_({ status: 'success', adminAuthStatus: getAdminAuthStatusGas_() });
  }

  if (action === 'ADMIN_LOGOUT') {
    if (adminToken) {
      CacheService.getScriptCache().remove(ADMIN_TOKEN_PREFIX_ + adminToken);
    }
    return jsonOut_({ status: 'success', message: 'Sesi Mod GPK / SU Koku telah dikunci.' });
  }

  if (action === 'ADMIN_SETUP' || action === 'ADMIN_LOGIN' || action === 'ADMIN_CHANGE_PIN') {
    var authLock = LockService.getScriptLock();
    authLock.waitLock(15000);
    try {
      var props = PropertiesService.getScriptProperties();
      if (action === 'ADMIN_SETUP') {
        if (getAdminAuthStatusGas_().configured) {
          return jsonOut_({ status: 'error', message: 'PIN GPK / SU Koku telah pun ditetapkan. Sila log masuk menggunakan PIN sedia ada.' });
        }
        var newSetupPin = String(data.pin || '').trim();
        if (newSetupPin.length < 4 || newSetupPin.length > 128) {
          return jsonOut_({ status: 'error', message: 'PIN / kata laluan mestilah antara 4 hingga 128 aksara.' });
        }
        var setupSalt = Utilities.getUuid().replace(/-/g, '');
        props.setProperty(ADMIN_HASH_PROP_, setupSalt + ':' + hashPinGas_(newSetupPin, setupSalt));
        return jsonOut_({
          status: 'success',
          token: issueAdminTokenGas_(),
          adminAuthStatus: { configured: true, source: 'gas' },
          message: 'PIN GPK / SU Koku berjaya ditetapkan.'
        });
      }

      if (action === 'ADMIN_LOGIN') {
        if (!getAdminAuthStatusGas_().configured) {
          return jsonOut_({ status: 'error', code: 'ADMIN_PIN_NOT_SETUP', message: 'PIN GPK / SU Koku belum ditetapkan lagi.' });
        }
        var loginPin = String(data.pin || '').trim();
        if (!loginPin || !verifyAdminPinGas_(loginPin)) {
          return jsonOut_({ status: 'error', message: 'PIN / kata laluan GPK tidak sah.' });
        }
        return jsonOut_({
          status: 'success',
          token: issueAdminTokenGas_(),
          adminAuthStatus: { configured: true, source: 'gas' },
          message: 'Mod GPK / SU Koku berjaya dibuka.'
        });
      }

      if (action === 'ADMIN_CHANGE_PIN') {
        if (!isValidAdminTokenGas_(adminToken)) {
          return jsonOut_({ status: 'error', code: 'ADMIN_AUTH_REQUIRED', message: 'Sesi GPK / SU Koku diperlukan untuk menukar PIN.' });
        }
        var curPin = String(data.currentPin || '').trim();
        var nextPin = String(data.newPin || '').trim();
        if (!curPin || !verifyAdminPinGas_(curPin)) {
          return jsonOut_({ status: 'error', message: 'PIN / kata laluan semasa tidak sah.' });
        }
        if (nextPin.length < 4 || nextPin.length > 128) {
          return jsonOut_({ status: 'error', message: 'PIN / kata laluan baharu mestilah antara 4 hingga 128 aksara.' });
        }
        var nextSalt = Utilities.getUuid().replace(/-/g, '');
        props.setProperty(ADMIN_HASH_PROP_, nextSalt + ':' + hashPinGas_(nextPin, nextSalt));
        CacheService.getScriptCache().remove(ADMIN_TOKEN_PREFIX_ + adminToken);
        return jsonOut_({
          status: 'success',
          token: issueAdminTokenGas_(),
          adminAuthStatus: { configured: true, source: 'gas' },
          message: 'PIN GPK / SU Koku berjaya dikemas kini.'
        });
      }
    } finally {
      authLock.releaseLock();
    }
  }

  if (ADMIN_ONLY_GAS_ACTIONS_[action] && getAdminAuthStatusGas_().configured && !isValidAdminTokenGas_(adminToken)) {
    return jsonOut_({
      status: 'error',
      code: 'ADMIN_AUTH_REQUIRED',
      message: 'Akses ditolak. Sila buka Mod GPK / SU Koku menggunakan PIN untuk melakukan tindakan ini.'
    });
  }

  // Muat naik fail ke Google Drive SEBELUM mengunci Google Sheets supaya guru lain tidak terhalang
  var preUploadedImgs = null;
  var preUploadedCartaUrl = '';
  var preUploadedPdfUrl = '';
  var preUploadedBorangUrl = '';
  var preUploadedTakwimSukanUrl = '';
  var preUploadedUnitDocUrl = '';
  var preUploadedSLogo = '';
  var preUploadedTLogo = '';

  if (action === 'SUBMIT_REPORT' || action === 'UPDATE_REPORT') {
    preUploadedImgs = [];
    for (var preI = 0; preI < 4; preI++) {
      var rawPreImg = (data.customImages && data.customImages[preI]) || '';
      preUploadedImgs.push(
        saveBase64ToDrive_(rawPreImg, (data.unit || 'Unit') + '_' + (data.week || 'W') + '_Img' + (preI + 1))
      );
    }
  } else if (action === 'UPLOAD_CARTA' && data.fileData && String(data.fileData).indexOf('data:') === 0) {
    preUploadedCartaUrl = saveBase64ToDrive_(data.fileData, 'Carta_' + data.unit + '_' + (data.fileName || 'carta'));
  } else if (action === 'SAVE_SILIBUS' && data.pdfData && String(data.pdfData).indexOf('data:') === 0) {
    preUploadedPdfUrl = saveBase64ToDrive_(data.pdfData, 'Silibus_' + data.unit + '_' + (data.pdfName || 'dokumen'));
  } else if (action === 'ADD_BORANG' && data.fileData && String(data.fileData).indexOf('data:') === 0) {
    var bMatch = String(data.fileData).match(/^data:(application\\/pdf|image\\/png|image\\/jpeg|image\\/jpg|image\\/webp);base64,/i);
    if (!bMatch) {
      return jsonOut_({ status: 'error', message: 'Format fail borang tidak disokong. Gunakan PDF, PNG, JPG atau WebP sahaja.' });
    }
    preUploadedBorangUrl = saveBase64ToDrive_(data.fileData, 'Borang_' + (data.code || data.title || 'dokumen'));
  } else if (action === 'SAVE_TAKWIM_SUKAN' && data.fileData && String(data.fileData).indexOf('data:') === 0) {
    var tsMatch = String(data.fileData).match(/^data:(application\\/pdf|image\\/png|image\\/jpeg|image\\/jpg|image\\/webp);base64,/i);
    if (!tsMatch) {
      return jsonOut_({ status: 'error', message: 'Format fail takwim tidak disokong. Gunakan imej (PNG, JPG, WebP) atau PDF sahaja.' });
    }
    preUploadedTakwimSukanUrl = saveBase64ToDrive_(data.fileData, 'TakwimSukan_' + (data.year || '') + '_' + (data.fileName || 'jadual'));
  } else if (action === 'SAVE_UNIT_DOCUMENT' && data.fileData && String(data.fileData).indexOf('data:') === 0) {
    var udMatch = String(data.fileData).match(/^data:(application\\/pdf|image\\/png|image\\/jpeg|image\\/jpg|image\\/webp);base64,/i);
    if (!udMatch) {
      return jsonOut_({ status: 'error', message: 'Format fail dokumen tidak disokong. Gunakan PDF, PNG, JPG atau WebP sahaja.' });
    }
    preUploadedUnitDocUrl = saveBase64ToDrive_(data.fileData, 'DokUnit_' + (data.category || 'doc') + '_' + (data.unit || '') + '_' + (data.fileName || 'dokumen'));
  } else if (action === 'SAVE_SCHOOL_PROFILE') {
    var rawPreS = String(data.schoolLogo || '').trim();
    var rawPreT = String(data.ts25Logo || '').trim();
    if (rawPreS && rawPreS.indexOf('/uploads/') !== 0) {
      preUploadedSLogo = rawPreS.length <= 45000 ? rawPreS : saveBase64ToDrive_(rawPreS, 'logo_sekolah');
    }
    if (rawPreT && rawPreT.indexOf('/uploads/') !== 0) {
      preUploadedTLogo = rawPreT.length <= 45000 ? rawPreT : saveBase64ToDrive_(rawPreT, 'logo_ts25');
    }
  }

  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    var ss = getOrCreateSpreadsheet_(false);

    if (action === 'SAVE_UNIT') {
      upsertUnitsInSheet_(ss, [data]);
      return jsonOut_({ status: 'success', message: 'Unit kokurikulum disimpan!' });
    }

    if (action === 'SAVE_UNITS') {
      upsertUnitsInSheet_(ss, Array.isArray(data) ? data : []);
      return jsonOut_({ status: 'success', message: 'Senarai unit kokurikulum dikemas kini!' });
    }

    if (action === 'UPDATE_UNIT') {
      var oldUnitName = String(data.oldName || '').trim().replace(/\\s+/g, ' ');
      var newUnitName = String(data.name || '').trim().replace(/\\s+/g, ' ');
      var newUnitType = normalizeKategoriGas_(data.type);
      if (!oldUnitName || !newUnitName || !newUnitType) {
        return jsonOut_({ status: 'error', message: 'Maklumat suntingan unit tidak sah.' });
      }
      if (newUnitName === 'Semua Unit (Perhimpunan Sekolah)' || newUnitName.toLowerCase().indexOf('peringkat ') === 0) {
        return jsonOut_({ status: 'error', message: 'Nama unit ini dikhaskan oleh sistem.' });
      }
      var uuSheet = ss.getSheetByName('Unit_Kokurikulum');
      var uuHeaders = getSheetHeaders_(uuSheet, DB_CONFIG.SHEETS.Unit_Kokurikulum);
      var oldUnitKey = normalizeUnitKeyGas_(oldUnitName);
      var newUnitKey = normalizeUnitKeyGas_(newUnitName);
      var existingUnits = readSheetRows_(ss, 'Unit_Kokurikulum');
      var nextUnitList = [];
      var placedNew = false;
      for (var uui = 0; uui < existingUnits.length; uui++) {
        var uName = pickField_(existingUnits[uui], ['name', 'namaUnit', 'unit']).replace(/\\s+/g, ' ');
        var uType = normalizeKategoriGas_(pickField_(existingUnits[uui], ['type', 'kategori', 'kategoriUnit', 'jenis'])) || 'Kelab & Persatuan';
        var uk = normalizeUnitKeyGas_(uName);
        if (!uk) continue;
        if (uk === oldUnitKey || uk === newUnitKey) {
          if (!placedNew) {
            nextUnitList.push({ name: newUnitName, type: newUnitType });
            placedNew = true;
          }
        } else {
          nextUnitList.push({ name: uName, type: uType });
        }
      }
      if (!placedNew) {
        nextUnitList.push({ name: newUnitName, type: newUnitType });
      }
      if (uuSheet.getLastRow() > 1) {
        uuSheet.getRange(2, 1, uuSheet.getLastRow() - 1, Math.max(uuHeaders.length, uuSheet.getLastColumn())).clearContent();
      }
      if (nextUnitList.length > 0) {
        var uuMatrix = nextUnitList.map(function (obj) { return writeRowByHeaders_(uuHeaders, obj); });
        uuSheet.getRange(2, 1, uuMatrix.length, uuHeaders.length).setValues(uuMatrix);
      }

      replaceUnitInSheetCells_(ss, 'Ahli_Jawatan', DB_CONFIG.SHEETS.Ahli_Jawatan, oldUnitKey, newUnitName, 'kategori', newUnitType, false);
      replaceUnitInSheetCells_(ss, 'Rekod_Kehadiran', DB_CONFIG.SHEETS.Rekod_Kehadiran, oldUnitKey, newUnitName, '', '', false);
      replaceUnitInSheetCells_(ss, 'Laporan_OPR', DB_CONFIG.SHEETS.Laporan_OPR, oldUnitKey, newUnitName, 'type', newUnitType, true);
      replaceUnitInSheetCells_(ss, 'Silibus_Unit', DB_CONFIG.SHEETS.Silibus_Unit, oldUnitKey, newUnitName, '', '', false);
      replaceUnitInSheetCells_(ss, 'Carta_Unit', DB_CONFIG.SHEETS.Carta_Unit, oldUnitKey, newUnitName, '', '', false);

      return jsonOut_({ status: 'success', message: 'Unit kokurikulum berjaya dikemas kini!' });
    }

    if (action === 'DELETE_UNIT') {
      var duSheet = ss.getSheetByName('Unit_Kokurikulum');
      var targetUnitName = String(data.name || '').trim().toLowerCase();
      var keptUnits = readSheetRows_(ss, 'Unit_Kokurikulum').filter(function (u) {
        return String(u.name || '').trim().toLowerCase() !== targetUnitName;
      });
      if (duSheet.getLastRow() > 1) {
        duSheet.getRange(2, 1, duSheet.getLastRow() - 1, DB_CONFIG.SHEETS.Unit_Kokurikulum.length).clearContent();
      }
      if (keptUnits.length > 0) {
        var duMatrix = keptUnits.map(function (obj) { return writeRowByHeaders_(DB_CONFIG.SHEETS.Unit_Kokurikulum, obj); });
        duSheet.getRange(2, 1, duMatrix.length, DB_CONFIG.SHEETS.Unit_Kokurikulum.length).setValues(duMatrix);
      }
      return jsonOut_({ status: 'success', message: 'Unit berjaya dipadam.' });
    }

    if (action === 'CLEAR_UNITS') {
      var cuSheet = ss.getSheetByName('Unit_Kokurikulum');
      if (cuSheet.getLastRow() > 1) {
        cuSheet.getRange(2, 1, cuSheet.getLastRow() - 1, DB_CONFIG.SHEETS.Unit_Kokurikulum.length).clearContent();
      }
      return jsonOut_({ status: 'success', message: 'Semua unit kokurikulum telah dikosongkan.' });
    }

    if (action === 'SUBMIT_REPORT') {
      var sheet = getSheetOrCreate_(ss, 'Laporan_OPR');
      var headers = DB_CONFIG.SHEETS.Laporan_OPR;
      var imgs = preUploadedImgs || ['', '', '', ''];
      var rowObj = {
        id: Number(data.id) || Date.now(),
        reportCategory: String(data.reportCategory || 'Laporan Perjumpaan Mingguan'),
        type: String(data.type || ''),
        unit: String(data.unit || ''),
        week: String(data.week || ''),
        date: String(data.date || ''),
        attendance: String(data.attendance || ''),
        participantCount: data.participantCount ? String(data.participantCount) : '',
        achievement: data.achievement ? String(data.achievement) : '',
        pikebm: String(data.pikebm || ''),
        kbat: String(data.kbat || ''),
        title: String(data.title || ''),
        summary: String(data.summary || ''),
        impact: String(data.impact || ''),
        teacher: String(data.teacher || ''),
        status: String(data.status || 'Menunggu Pengesahan'),
        verifiedBy: '',
        verifiedDate: '',
        img1: imgs[0] || '', img2: imgs[1] || '', img3: imgs[2] || '',
        img4: imgs[3] || '', img5: '', img6: '',
        location: String(data.location || '').trim(),
        administrator: String(data.administrator || '').trim(),
        objective: String(data.objective || '').trim(),
        constraints: String(data.constraints || '').trim()
      };
      headers = getSheetHeaders_(sheet, DB_CONFIG.SHEETS.Laporan_OPR);
      var extraCols = ['location', 'administrator', 'objective', 'constraints'];
      for (var ec = 0; ec < extraCols.length; ec++) {
        if (headers.indexOf(extraCols[ec]) === -1) {
          headers.push(extraCols[ec]);
          sheet.getRange(1, headers.length).setValue(extraCols[ec]);
        }
      }
      sheet.appendRow(writeRowByHeaders_(headers, rowObj));
      if (rowObj.reportCategory !== 'Laporan Pertandingan / Program') {
        upsertUnitsInSheet_(ss, [{ name: rowObj.unit, type: rowObj.type }]);
      }
      return jsonOut_({ status: 'success', message: 'Laporan & gambar disimpan ke Google Sheets & Drive!', imageUrls: imgs });
    }

    if (action === 'UPDATE_REPORT') {
      var uRepSheet = getSheetOrCreate_(ss, 'Laporan_OPR');
      var uRepHeaders = DB_CONFIG.SHEETS.Laporan_OPR;
      var uRepRows = readSheetRows_(ss, 'Laporan_OPR');
      var uImgs = preUploadedImgs || ['', '', '', ''];
      var foundRepIdx = -1;
      for (var uri = 0; uri < uRepRows.length; uri++) {
        if (String(uRepRows[uri].id) === String(data.id)) {
          foundRepIdx = uri;
          break;
        }
      }
      if (foundRepIdx === -1) {
        return jsonOut_({ status: 'error', message: 'Laporan tidak ditemui di Google Sheets.' });
      }
      var prevRep = uRepRows[foundRepIdx];
      var updatedRowObj = {
        id: Number(prevRep.id) || Number(data.id),
        reportCategory: String(data.reportCategory || prevRep.reportCategory || 'Laporan Perjumpaan Mingguan'),
        type: String(data.type !== undefined ? data.type : prevRep.type || ''),
        unit: String(data.unit !== undefined ? data.unit : prevRep.unit || ''),
        week: String(data.week !== undefined ? data.week : prevRep.week || ''),
        date: String(data.date !== undefined ? data.date : prevRep.date || ''),
        attendance: String(data.attendance !== undefined ? data.attendance : prevRep.attendance || ''),
        participantCount: data.participantCount ? String(data.participantCount) : '',
        achievement: data.achievement ? String(data.achievement) : '',
        pikebm: String(data.pikebm !== undefined ? data.pikebm : prevRep.pikebm || ''),
        kbat: String(data.kbat !== undefined ? data.kbat : prevRep.kbat || ''),
        title: String(data.title !== undefined ? data.title : prevRep.title || ''),
        summary: String(data.summary !== undefined ? data.summary : prevRep.summary || ''),
        impact: String(data.impact !== undefined ? data.impact : prevRep.impact || ''),
        teacher: String(data.teacher !== undefined ? data.teacher : prevRep.teacher || ''),
        status: String(prevRep.status || 'Menunggu Pengesahan'),
        verifiedBy: String(prevRep.verifiedBy || ''),
        verifiedDate: String(prevRep.verifiedDate || ''),
        img1: uImgs[0] || '', img2: uImgs[1] || '', img3: uImgs[2] || '',
        img4: uImgs[3] || '', img5: '', img6: '',
        location: data.location !== undefined ? String(data.location || '').trim() : String(prevRep.location || ''),
        administrator: data.administrator !== undefined ? String(data.administrator || '').trim() : String(prevRep.administrator || ''),
        objective: data.objective !== undefined ? String(data.objective || '').trim() : String(prevRep.objective || ''),
        constraints: data.constraints !== undefined ? String(data.constraints || '').trim() : String(prevRep.constraints || '')
      };
      uRepHeaders = getSheetHeaders_(uRepSheet, DB_CONFIG.SHEETS.Laporan_OPR);
      var uExtraCols = ['location', 'administrator', 'objective', 'constraints'];
      for (var uec = 0; uec < uExtraCols.length; uec++) {
        if (uRepHeaders.indexOf(uExtraCols[uec]) === -1) {
          uRepHeaders.push(uExtraCols[uec]);
          uRepSheet.getRange(1, uRepHeaders.length).setValue(uExtraCols[uec]);
        }
      }
      uRepSheet.getRange(foundRepIdx + 2, 1, 1, uRepHeaders.length).setValues([writeRowByHeaders_(uRepHeaders, updatedRowObj)]);
      if (updatedRowObj.reportCategory !== 'Laporan Pertandingan / Program') {
        upsertUnitsInSheet_(ss, [{ name: updatedRowObj.unit, type: updatedRowObj.type }]);
      }
      return jsonOut_({ status: 'success', message: 'Laporan OPR berjaya dikemas kini!', imageUrls: uImgs });
    }

    if (action === 'DELETE_REPORT') {
      var dRepSheet = getSheetOrCreate_(ss, 'Laporan_OPR');
      var dRepRows = readSheetRows_(ss, 'Laporan_OPR');
      for (var dri = dRepRows.length - 1; dri >= 0; dri--) {
        if (String(dRepRows[dri].id) === String(data.id)) {
          dRepSheet.deleteRow(dri + 2);
          return jsonOut_({ status: 'success', message: 'Laporan OPR berjaya dipadam!' });
        }
      }
      return jsonOut_({ status: 'error', message: 'Laporan tidak ditemui di Google Sheets.' });
    }

    if (action === 'VERIFY_REPORT') {
      var vSheet = getSheetOrCreate_(ss, 'Laporan_OPR');
      var vRows = readSheetRows_(ss, 'Laporan_OPR');
      for (var vi = 0; vi < vRows.length; vi++) {
        if (String(vRows[vi].id) === String(data.id)) {
          vSheet.getRange(vi + 2, 16, 1, 3).setValues([[
            'Disahkan',
            String(data.verifiedBy || 'GPK Kokurikulum'),
            String(data.verifiedDate || Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd'))
          ]]);
          break;
        }
      }
      return jsonOut_({ status: 'success', message: 'Pengesahan digital direkodkan!' });
    }

    if (action === 'ADD_TAKWIM') {
      var tSheet = getSheetOrCreate_(ss, 'Takwim_Koku');
      var newTakwimId = Number(data.id) || Date.now();
      tSheet.appendRow(writeRowByHeaders_(DB_CONFIG.SHEETS.Takwim_Koku, {
        id: newTakwimId,
        date: String(data.date || ''),
        title: String(data.title || ''),
        cat: String(data.cat || ''),
        status: String(data.status || 'Dirancang'),
        linkedId: data.linkedId ? Number(data.linkedId) : ''
      }));
      return jsonOut_({ status: 'success', id: newTakwimId, message: 'Takwim dikemas kini!' });
    }

    if (action === 'UPDATE_TAKWIM_STATUS') {
      var tsSheet = getSheetOrCreate_(ss, 'Takwim_Koku');
      var tRows = readSheetRows_(ss, 'Takwim_Koku');
      for (var ti = 0; ti < tRows.length; ti++) {
        var matchById = data.id != null && tRows[ti].id && String(tRows[ti].id) === String(data.id);
        var matchByKey = tRows[ti].date === String(data.date || '') && tRows[ti].title === String(data.title || '');
        if (matchById || matchByKey) {
          tsSheet.getRange(ti + 2, 5).setValue(String(data.status || 'Dirancang'));
          break;
        }
      }
      return jsonOut_({ status: 'success', message: 'Status takwim berjaya dikemas kini.' });
    }

    if (action === 'UPDATE_TAKWIM') {
      var utSheet = getSheetOrCreate_(ss, 'Takwim_Koku');
      var utRows = readSheetRows_(ss, 'Takwim_Koku');
      var uOrigDate = String(data.origDate || data.date || '');
      var uOrigTitle = String(data.origTitle || data.title || '');
      var uFound = false;
      for (var uti = 0; uti < utRows.length; uti++) {
        var uMatchId = data.id != null && utRows[uti].id && String(utRows[uti].id) === String(data.id);
        var uMatchKey = utRows[uti].date === uOrigDate && utRows[uti].title === uOrigTitle;
        if (uMatchId || uMatchKey) {
          var uRowArr = writeRowByHeaders_(DB_CONFIG.SHEETS.Takwim_Koku, {
            id: utRows[uti].id || data.id || Date.now(),
            date: String(data.date || ''),
            title: String(data.title || ''),
            cat: String(data.cat || ''),
            status: String(data.status || 'Dirancang'),
            linkedId: data.linkedId ? Number(data.linkedId) : ''
          });
          utSheet.getRange(uti + 2, 1, 1, uRowArr.length).setValues([uRowArr]);
          uFound = true;
          break;
        }
      }
      if (!uFound) {
        return jsonOut_({ status: 'error', message: 'Rekod takwim tidak ditemui.' });
      }
      return jsonOut_({ status: 'success', message: 'Aktiviti takwim berjaya dikemas kini.' });
    }

    if (action === 'DELETE_TAKWIM') {
      var dtSheet = getSheetOrCreate_(ss, 'Takwim_Koku');
      var dtRows = readSheetRows_(ss, 'Takwim_Koku');
      var dFound = false;
      for (var dti = 0; dti < dtRows.length; dti++) {
        var dMatchId = data.id != null && dtRows[dti].id && String(dtRows[dti].id) === String(data.id);
        var dMatchKey = dtRows[dti].date === String(data.date || '') && dtRows[dti].title === String(data.title || '');
        if (dMatchId || dMatchKey) {
          dtSheet.deleteRow(dti + 2);
          dFound = true;
          break;
        }
      }
      if (!dFound) {
        return jsonOut_({ status: 'error', message: 'Rekod takwim tidak ditemui.' });
      }
      return jsonOut_({ status: 'success', message: 'Aktiviti takwim berjaya dipadam.' });
    }

    if (action === 'UPLOAD_CARTA') {
      var cSheet = getSheetOrCreate_(ss, 'Carta_Unit');
      var targetCartaUnit = String(data.unit || '').trim();
      var targetCartaKey = normalizeUnitKeyGas_(targetCartaUnit);
      var updatedAt = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'dd/MM/yyyy');
      var cRows = readSheetRows_(ss, 'Carta_Unit');
      var foundIdx = -1;
      for (var ci = 0; ci < cRows.length; ci++) {
        if (normalizeUnitKeyGas_(cRows[ci].unit) === targetCartaKey) { foundIdx = ci; break; }
      }
      var existingCartaUrl = foundIdx !== -1 ? String(cRows[foundIdx].fileUrl || '') : '';
      var fileUrl = preUploadedCartaUrl || String(data.fileData || '') || existingCartaUrl;
      var finalCartaName = String(data.fileName || (foundIdx !== -1 ? cRows[foundIdx].fileName : 'Carta') || 'Carta').trim();
      var cRow = writeRowByHeaders_(DB_CONFIG.SHEETS.Carta_Unit, {
        unit: targetCartaUnit,
        fileUrl: fileUrl,
        fileName: finalCartaName,
        updatedAt: updatedAt
      });
      if (foundIdx !== -1) {
        cSheet.getRange(foundIdx + 2, 1, 1, cRow.length).setValues([cRow]);
      } else {
        cSheet.appendRow(cRow);
      }
      return jsonOut_({ status: 'success', fileUrl: fileUrl, updatedAt: updatedAt });
    }

    if (action === 'DELETE_CARTA') {
      var dcSheet = getSheetOrCreate_(ss, 'Carta_Unit');
      var dcKey = normalizeUnitKeyGas_(data.unit);
      var dcRows = readSheetRows_(ss, 'Carta_Unit');
      for (var dci = dcRows.length - 1; dci >= 0; dci--) {
        if (normalizeUnitKeyGas_(dcRows[dci].unit) === dcKey) {
          dcSheet.deleteRow(dci + 2);
        }
      }
      return jsonOut_({ status: 'success', message: 'Carta organisasi telah dipadam.' });
    }

    if (action === 'SAVE_SILIBUS') {
      var sSheet = getSheetOrCreate_(ss, 'Silibus_Unit');
      var targetSilUnit = String(data.unit || '').trim();
      var targetSilKey = normalizeUnitKeyGas_(targetSilUnit);
      var existingS = readSheetRows_(ss, 'Silibus_Unit');
      var pdfUrl = preUploadedPdfUrl || '';
      if (!pdfUrl && !data.removePdf) {
        for (var si = 0; si < existingS.length; si++) {
          if (normalizeUnitKeyGas_(existingS[si].unit) === targetSilKey && existingS[si].pdfUrl) {
            pdfUrl = String(existingS[si].pdfUrl);
            break;
          }
        }
      }
      var kept = existingS.filter(function (row) { return normalizeUnitKeyGas_(row.unit) !== targetSilKey; });
      var topics = data.topics || [];
      for (var tp = 0; tp < topics.length; tp++) {
        kept.push({
          unit: targetSilUnit,
          week: String(topics[tp].week || ''),
          topic: String(topics[tp].topic || ''),
          skill: String(topics[tp].skill || ''),
          done: Boolean(topics[tp].done),
          pdfUrl: pdfUrl
        });
      }
      if (sSheet.getLastRow() > 1) {
        sSheet.getRange(2, 1, sSheet.getLastRow() - 1, DB_CONFIG.SHEETS.Silibus_Unit.length).clearContent();
      }
      if (kept.length > 0) {
        var sMatrix = kept.map(function (obj) { return writeRowByHeaders_(DB_CONFIG.SHEETS.Silibus_Unit, obj); });
        sSheet.getRange(2, 1, sMatrix.length, DB_CONFIG.SHEETS.Silibus_Unit.length).setValues(sMatrix);
      }
      return jsonOut_({ status: 'success', pdfUrl: pdfUrl });
    }

    if (action === 'DELETE_SILIBUS') {
      var dsSheet = getSheetOrCreate_(ss, 'Silibus_Unit');
      var dsKey = normalizeUnitKeyGas_(data.unit);
      var dsMode = String(data.mode || 'all');
      var dsRows = readSheetRows_(ss, 'Silibus_Unit');
      var dsNext;
      if (dsMode === 'pdf') {
        dsNext = dsRows.map(function (row) {
          if (normalizeUnitKeyGas_(row.unit) === dsKey) {
            return {
              unit: row.unit,
              week: row.week,
              topic: row.topic,
              skill: row.skill,
              done: Boolean(row.done === true || String(row.done).toLowerCase() === 'true'),
              pdfUrl: ''
            };
          }
          return row;
        });
      } else {
        dsNext = dsRows.filter(function (row) { return normalizeUnitKeyGas_(row.unit) !== dsKey; });
      }
      if (dsSheet.getLastRow() > 1) {
        dsSheet.getRange(2, 1, dsSheet.getLastRow() - 1, DB_CONFIG.SHEETS.Silibus_Unit.length).clearContent();
      }
      if (dsNext.length > 0) {
        var dsMatrix = dsNext.map(function (obj) { return writeRowByHeaders_(DB_CONFIG.SHEETS.Silibus_Unit, obj); });
        dsSheet.getRange(2, 1, dsMatrix.length, DB_CONFIG.SHEETS.Silibus_Unit.length).setValues(dsMatrix);
      }
      return jsonOut_({ status: 'success', message: dsMode === 'pdf' ? 'Dokumen PDF silibus telah dipadam.' : 'Silibus unit telah dipadam.' });
    }

    if (action === 'SAVE_MEMBER') {
      var singleSheet = getSheetOrCreate_(ss, 'Ahli_Jawatan');
      var singleHeaders = getSheetHeaders_(singleSheet, DB_CONFIG.SHEETS.Ahli_Jawatan);
      var singleIc = cleanIdOrIcGas_(data.noIc);
      var singleSid = cleanIdOrIcGas_(data.studentId);
      var finalSingleId = singleIc || singleSid;
      var singleUnit = String(data.unit || '').trim().replace(/\\s+/g, ' ');
      var singleUnitKey = normalizeUnitKeyGas_(singleUnit);
      if (!finalSingleId || !data.name || !singleUnit) {
        return jsonOut_({ status: 'error', message: 'No. IC (ID Murid), nama dan unit diperlukan.' });
      }
      var singleKelas = String(data.kelas || '').trim();
      var singleObj = {
        studentId: finalSingleId,
        noIc: finalSingleId,
        name: String(data.name || '').trim().replace(/\\s+/g, ' '),
        tahun: normalizeTahunGas_(data.tahun, singleKelas),
        kelas: singleKelas,
        unit: singleUnit,
        jawatan: String(data.jawatan || 'Ahli Aktif').trim(),
        skorJawatan: Number(data.skorJawatan || 4),
        jantina: data.jantina ? String(data.jantina).trim() : '',
        kategori: data.kategori ? String(data.kategori).trim() : ''
      };
      var singleValues = singleSheet.getLastRow() >= 2 ? singleSheet.getDataRange().getValues() : [];
      var colSid = singleHeaders.indexOf('studentId');
      var colIc = singleHeaders.indexOf('noIc');
      var colUnit = singleHeaders.indexOf('unit');
      var matchedRowNumbers = [];
      for (var sr = 1; sr < singleValues.length; sr++) {
        var rSid = colSid !== -1 ? cleanIdOrIcGas_(singleValues[sr][colSid]).toLowerCase() : '';
        var rIc = colIc !== -1 ? cleanIdOrIcGas_(singleValues[sr][colIc]).toLowerCase() : '';
        var rUnit = colUnit !== -1 ? normalizeUnitKeyGas_(singleValues[sr][colUnit]) : '';
        var idMatch =
          rSid === finalSingleId.toLowerCase() ||
          rIc === finalSingleId.toLowerCase() ||
          (singleSid && (rSid === singleSid.toLowerCase() || rIc === singleSid.toLowerCase()));
        if (idMatch && rUnit === singleUnitKey) {
          matchedRowNumbers.push(sr + 1);
        }
      }
      var singleRowArr = writeRowByHeaders_(singleHeaders, singleObj);
      if (matchedRowNumbers.length === 1) {
        var updRow = matchedRowNumbers[0];
        if (colSid !== -1) singleSheet.getRange(updRow, colSid + 1).setNumberFormat('@');
        if (colIc !== -1) singleSheet.getRange(updRow, colIc + 1).setNumberFormat('@');
        singleSheet.getRange(updRow, 1, 1, singleRowArr.length).setValues([singleRowArr]);
      } else if (matchedRowNumbers.length === 0) {
        var nextRowNum = Math.max(singleSheet.getLastRow() + 1, 2);
        if (colSid !== -1) singleSheet.getRange(nextRowNum, colSid + 1).setNumberFormat('@');
        if (colIc !== -1) singleSheet.getRange(nextRowNum, colIc + 1).setNumberFormat('@');
        singleSheet.getRange(nextRowNum, 1, 1, singleRowArr.length).setValues([singleRowArr]);
      } else {
        var cleanedM = dedupeAhliRows_(readSheetRows_(ss, 'Ahli_Jawatan')).rows.filter(function (row) {
          var rid = cleanIdOrIcGas_(row.noIc || row.studentId).toLowerCase();
          return !(rid === finalSingleId.toLowerCase() && normalizeUnitKeyGas_(row.unit) === singleUnitKey);
        });
        cleanedM.push(singleObj);
        writeCleanAhliSheet_(ss, cleanedM);
      }
      if (singleObj.unit && singleObj.kategori) {
        upsertUnitsInSheet_(ss, [{ name: singleObj.unit, type: singleObj.kategori }]);
      }
      return jsonOut_({ status: 'success', message: 'Maklumat ahli & jawatan disimpan ke Google Sheets!' });
    }

    if (action === 'SAVE_MEMBERS_BATCH') {
      var incoming = Array.isArray(data) ? data : [];
      var baseDedupe = dedupeAhliRows_(readSheetRows_(ss, 'Ahli_Jawatan'));
      var mRows = baseDedupe.rows;

      var zeroPrefixed = {};
      for (var zi = 0; zi < mRows.length; zi++) {
        if (/^0\\d{11}$/.test(mRows[zi].noIc || mRows[zi].studentId)) {
          zeroPrefixed[mRows[zi].noIc || mRows[zi].studentId] = true;
        }
      }
      for (var zj = 0; zj < incoming.length; zj++) {
        var zIn = cleanIdOrIcGas_((incoming[zj] && incoming[zj].noIc) || (incoming[zj] && incoming[zj].studentId));
        if (/^0\\d{11}$/.test(zIn)) zeroPrefixed[zIn] = true;
      }

      var existingIdxMap = {};
      for (var ex = 0; ex < mRows.length; ex++) {
        var exId = cleanIdOrIcGas_(mRows[ex].noIc || mRows[ex].studentId);
        if (/^\\d{11}$/.test(exId) && zeroPrefixed['0' + exId]) {
          exId = '0' + exId;
          mRows[ex].studentId = exId;
          mRows[ex].noIc = exId;
        }
        var exUnit = normalizeUnitKeyGas_(mRows[ex].unit);
        if (exId && exUnit) {
          existingIdxMap[exId.toLowerCase() + '||' + exUnit] = ex;
        }
      }

      var discoveredUnits = [];
      for (var mi = 0; mi < incoming.length; mi++) {
        var item = incoming[mi];
        if (!item || !item.name || !item.unit) continue;
        var itemNoIc = cleanIdOrIcGas_(item.noIc);
        var itemSid = cleanIdOrIcGas_(item.studentId);
        var cleanId = itemNoIc || itemSid;
        if (/^\\d{11}$/.test(cleanId) && zeroPrefixed['0' + cleanId]) {
          cleanId = '0' + cleanId;
        }
        if (!cleanId) continue;
        var cleanUnit = String(item.unit).trim().replace(/\\s+/g, ' ');
        var unitKey = normalizeUnitKeyGas_(cleanUnit);
        var lookupKey = cleanId.toLowerCase() + '||' + unitKey;
        var matchIdx = existingIdxMap[lookupKey] !== undefined ? existingIdxMap[lookupKey] : -1;
        if (matchIdx === -1 && itemSid && itemSid.toLowerCase() !== cleanId.toLowerCase()) {
          var legacyLookup = itemSid.toLowerCase() + '||' + unitKey;
          if (existingIdxMap[legacyLookup] !== undefined) {
            matchIdx = existingIdxMap[legacyLookup];
            existingIdxMap[lookupKey] = matchIdx;
          }
        }
        var katVal = item.kategori ? String(item.kategori).trim() : (matchIdx !== -1 ? mRows[matchIdx].kategori || '' : '');
        var cleanKelas = String(item.kelas || '').trim();
        var nextRec = {
          studentId: cleanId,
          noIc: cleanId,
          name: String(item.name).trim().replace(/\\s+/g, ' '),
          tahun: normalizeTahunGas_(item.tahun, cleanKelas),
          kelas: cleanKelas,
          unit: cleanUnit,
          jawatan: String(item.jawatan || 'Ahli Aktif').trim(),
          skorJawatan: Number(item.skorJawatan || 4),
          jantina: item.jantina ? String(item.jantina).trim() : '',
          kategori: katVal
        };
        if (matchIdx !== -1) {
          mRows[matchIdx] = nextRec;
        } else {
          existingIdxMap[lookupKey] = mRows.length;
          mRows.push(nextRec);
        }
        if (nextRec.unit && nextRec.kategori) {
          discoveredUnits.push({ name: nextRec.unit, type: nextRec.kategori });
        }
      }

      var finalClean = dedupeAhliRows_(mRows).rows;
      writeCleanAhliSheet_(ss, finalClean);
      upsertUnitsInSheet_(ss, discoveredUnits);
      return jsonOut_({ status: 'success', message: 'Maklumat ahli & jawatan disimpan ke Google Sheets!' });
    }

    if (action === 'DELETE_STUDENT' || action === 'DELETE_MEMBER') {
      var targetId = cleanIdOrIcGas_(data.studentId).toLowerCase();
      var targetUnit = action === 'DELETE_MEMBER' ? normalizeUnitKeyGas_(data.unit) : '';
      var currentClean = dedupeAhliRows_(readSheetRows_(ss, 'Ahli_Jawatan')).rows;
      var remaining = currentClean.filter(function (a) {
        var rowId = cleanIdOrIcGas_(a.studentId).toLowerCase();
        var rowIc = cleanIdOrIcGas_(a.noIc).toLowerCase();
        var matchStudent = rowId === targetId || (rowIc && rowIc === targetId);
        if (targetUnit) {
          return !(matchStudent && normalizeUnitKeyGas_(a.unit) === targetUnit);
        }
        return !matchStudent;
      });
      writeCleanAhliSheet_(ss, remaining);
      return jsonOut_({ status: 'success', message: 'Rekod berjaya dipadam.' });
    }

    if (action === 'SET_DEFAULT_JAWATAN_AKTIF') {
      var jMode = data && data.mode === 'all' ? 'all' : 'legacy';
      var jUnitRaw = data && data.unit ? String(data.unit).trim() : '';
      var jTargetUnit = (jUnitRaw && jUnitRaw !== 'Semua') ? normalizeUnitKeyGas_(jUnitRaw) : '';
      var allClean = dedupeAhliRows_(readSheetRows_(ss, 'Ahli_Jawatan')).rows;
      var updatedCount = 0;
      var updatedRows = allClean.map(function (a) {
        if (jTargetUnit && normalizeUnitKeyGas_(a.unit) !== jTargetUnit) return a;
        var curJ = String(a.jawatan || '').trim().toLowerCase();
        var shouldUpd = jMode === 'all' || !curJ || curJ === '-' || curJ === 'ahli biasa';
        if (!shouldUpd) return a;
        if (a.jawatan === 'Ahli Aktif' && Number(a.skorJawatan) === 4) return a;
        updatedCount++;
        return {
          studentId: a.studentId,
          noIc: a.noIc,
          name: a.name,
          tahun: a.tahun,
          kelas: a.kelas,
          unit: a.unit,
          jawatan: 'Ahli Aktif',
          skorJawatan: 4,
          jantina: a.jantina || '',
          kategori: a.kategori || ''
        };
      });
      writeCleanAhliSheet_(ss, updatedRows);
      return jsonOut_({
        status: 'success',
        updatedCount: updatedCount,
        message: updatedCount + ' rekod jawatan murid telah dikemas kini kepada Ahli Aktif (4 markah).'
      });
    }

    if (action === 'SAVE_ATTENDANCE') {
      var kSheet = getSheetOrCreate_(ss, 'Rekod_Kehadiran');
      var kHeaders = getSheetHeaders_(kSheet, DB_CONFIG.SHEETS.Rekod_Kehadiran);
      var targetUnit = String(data.unit || '').trim().replace(/\\s+/g, ' ');
      var targetWeek = String(data.week || '').trim();
      var targetUnitKey = normalizeUnitKeyGas_(targetUnit);
      var targetWeekKey = targetWeek.toLowerCase();

      var absIdsArr = Array.isArray(data.absentIds)
        ? data.absentIds.map(function (x) { return cleanIdOrIcGas_(x); }).filter(Boolean)
        : String(data.absentIds || '').split(',').map(function (x) { return cleanIdOrIcGas_(x); }).filter(Boolean);
      var absNamesStr = Array.isArray(data.absentNames)
        ? data.absentNames.join(', ')
        : String(data.absentNames || '');

      var kRec = {
        unit: targetUnit,
        week: targetWeek,
        date: String(data.date || ''),
        totalAhli: Number(data.totalAhli || 0),
        totalHadir: Number(data.totalHadir || 0),
        absentIds: absIdsArr.join(', '),
        absentNames: absNamesStr
      };
      var kRowArr = writeRowByHeaders_(kHeaders, kRec);
      var absColIdx = kHeaders.indexOf('absentIds');
      var unitColK = kHeaders.indexOf('unit');
      var weekColK = kHeaders.indexOf('week');
      var kValues = kSheet.getLastRow() >= 2 ? kSheet.getDataRange().getValues() : [];
      var kMatchedRows = [];
      for (var kr = 1; kr < kValues.length; kr++) {
        var rU = unitColK !== -1 ? normalizeUnitKeyGas_(kValues[kr][unitColK]) : '';
        var rW = weekColK !== -1 ? String(kValues[kr][weekColK] || '').trim().toLowerCase() : '';
        if (rU === targetUnitKey && rW === targetWeekKey) {
          kMatchedRows.push(kr + 1);
        }
      }

      if (kMatchedRows.length === 1) {
        var targetRowNum = kMatchedRows[0];
        if (absColIdx !== -1) kSheet.getRange(targetRowNum, absColIdx + 1).setNumberFormat('@');
        kSheet.getRange(targetRowNum, 1, 1, kRowArr.length).setValues([kRowArr]);
      } else if (kMatchedRows.length === 0) {
        var appendRowNum = Math.max(kSheet.getLastRow() + 1, 2);
        if (absColIdx !== -1) kSheet.getRange(appendRowNum, absColIdx + 1).setNumberFormat('@');
        kSheet.getRange(appendRowNum, 1, 1, kRowArr.length).setValues([kRowArr]);
      } else {
        var kList = dedupeKehadiranRows_(readSheetRows_(ss, 'Rekod_Kehadiran'), {});
        var updatedList = [];
        var replaced = false;
        for (var ki = 0; ki < kList.length; ki++) {
          var itemK = kList[ki];
          var itemObj = {
            unit: itemK.unit,
            week: itemK.week,
            date: itemK.date,
            totalAhli: itemK.totalAhli,
            totalHadir: itemK.totalHadir,
            absentIds: (itemK.absentIds || []).join(', '),
            absentNames: itemK.absentNames || ''
          };
          if (normalizeUnitKeyGas_(itemK.unit) === targetUnitKey && String(itemK.week || '').trim().toLowerCase() === targetWeekKey) {
            if (!replaced) {
              updatedList.push(kRec);
              replaced = true;
            }
          } else {
            updatedList.push(itemObj);
          }
        }
        if (!replaced) updatedList.push(kRec);
        if (kSheet.getLastRow() > 1) {
          kSheet.getRange(2, 1, kSheet.getLastRow() - 1, Math.max(kHeaders.length, kSheet.getLastColumn())).clearContent();
        }
        if (updatedList.length > 0) {
          if (absColIdx !== -1) kSheet.getRange(2, absColIdx + 1, updatedList.length, 1).setNumberFormat('@');
          var kMatrix = updatedList.map(function (obj) { return writeRowByHeaders_(kHeaders, obj); });
          kSheet.getRange(2, 1, kMatrix.length, kHeaders.length).setValues(kMatrix);
        }
      }
      return jsonOut_({ status: 'success', message: 'Rekod kehadiran disimpan!' });
    }

    if (action === 'RESET_ATTENDANCE') {
      var rkSheet = getSheetOrCreate_(ss, 'Rekod_Kehadiran');
      var rkHeaders = getSheetHeaders_(rkSheet, DB_CONFIG.SHEETS.Rekod_Kehadiran);
      var rkMode = String(data.mode || 'single');
      if (rkMode === 'all') {
        var rkTotalRows = Math.max(0, rkSheet.getLastRow() - 1);
        if (rkTotalRows > 0) {
          rkSheet.getRange(2, 1, rkTotalRows, Math.max(rkHeaders.length, rkSheet.getLastColumn())).clearContent();
        }
        return jsonOut_({
          status: 'success',
          removedCount: rkTotalRows,
          message: 'Semua ' + rkTotalRows + ' rekod kehadiran telah direset.'
        });
      }
      var rkTargetUnit = String(data.unit || '').trim();
      var rkTargetWeek = String(data.week || '').trim();
      var rkUnitKey = normalizeUnitKeyGas_(rkTargetUnit);
      var rkWeekKey = rkTargetWeek.toLowerCase();
      var rkUnitCol = rkHeaders.indexOf('unit');
      var rkWeekCol = rkHeaders.indexOf('week');
      var rkValues = rkSheet.getLastRow() >= 2 ? rkSheet.getDataRange().getValues() : [];
      var rkRemoved = 0;
      for (var rki = rkValues.length - 1; rki >= 1; rki--) {
        var curUnit = rkUnitCol !== -1 ? normalizeUnitKeyGas_(rkValues[rki][rkUnitCol]) : '';
        var curWeek = rkWeekCol !== -1 ? String(rkValues[rki][rkWeekCol] || '').trim().toLowerCase() : '';
        if (curUnit === rkUnitKey && curWeek === rkWeekKey) {
          rkSheet.deleteRow(rki + 1);
          rkRemoved++;
        }
      }
      return jsonOut_({
        status: 'success',
        removedCount: rkRemoved,
        message: 'Rekod kehadiran ' + rkTargetUnit + ' (' + rkTargetWeek + ') telah direset.'
      });
    }

    if (action === 'SYNC_AND_CLEAN_DB') {
      var rawAhliRows = readSheetRows_(ss, 'Ahli_Jawatan');
      var syncAhliResult = dedupeAhliRows_(rawAhliRows);
      var cleanAhli = syncAhliResult.rows;
      var removedAhli = Math.max(0, syncAhliResult.expandedCount - cleanAhli.length);
      writeCleanAhliSheet_(ss, cleanAhli);

      var rawUnitRows = readSheetRows_(ss, 'Unit_Kokurikulum');
      var parsedUnits = rawUnitRows.map(function (u) {
        return {
          name: pickField_(u, ['name', 'namaUnit', 'unit']),
          type: normalizeKategoriGas_(pickField_(u, ['type', 'kategori', 'kategoriUnit', 'jenis'])) || 'Kelab & Persatuan'
        };
      });
      var dedupedUnits = dedupeUnitsList_(parsedUnits);
      var removedUnits = Math.max(0, rawUnitRows.length - dedupedUnits.length);
      var uSheet = ss.getSheetByName('Unit_Kokurikulum');
      var uHeaders = getSheetHeaders_(uSheet, DB_CONFIG.SHEETS.Unit_Kokurikulum);
      if (uSheet.getLastRow() > 1) {
        uSheet.getRange(2, 1, uSheet.getLastRow() - 1, Math.max(uHeaders.length, uSheet.getLastColumn())).clearContent();
      }
      if (dedupedUnits.length > 0) {
        var uMatrix = dedupedUnits.map(function (obj) { return writeRowByHeaders_(uHeaders, obj); });
        uSheet.getRange(2, 1, uMatrix.length, uHeaders.length).setValues(uMatrix);
      }
      var discoveredFromAhli = cleanAhli
        .filter(function (a) { return a.unit && a.kategori; })
        .map(function (a) { return { name: a.unit, type: a.kategori }; });
      upsertUnitsInSheet_(ss, discoveredFromAhli);

      var rawKehadiranRows = readSheetRows_(ss, 'Rekod_Kehadiran');
      var cleanKehadiran = dedupeKehadiranRows_(rawKehadiranRows, syncAhliResult.idAliasMap);
      var removedKehadiran = Math.max(0, rawKehadiranRows.length - cleanKehadiran.length);
      var khSheet = ss.getSheetByName('Rekod_Kehadiran');
      var khHeaders = getSheetHeaders_(khSheet, DB_CONFIG.SHEETS.Rekod_Kehadiran);
      if (khSheet.getLastRow() > 1) {
        khSheet.getRange(2, 1, khSheet.getLastRow() - 1, Math.max(khHeaders.length, khSheet.getLastColumn())).clearContent();
      }
      if (cleanKehadiran.length > 0) {
        var khAbsCol = khHeaders.indexOf('absentIds') + 1;
        if (khAbsCol > 0) khSheet.getRange(2, khAbsCol, cleanKehadiran.length, 1).setNumberFormat('@');
        var khMatrix = cleanKehadiran.map(function (obj) {
          return writeRowByHeaders_(khHeaders, {
            unit: obj.unit,
            week: obj.week,
            date: obj.date,
            totalAhli: obj.totalAhli,
            totalHadir: obj.totalHadir,
            absentIds: (obj.absentIds || []).join(', '),
            absentNames: obj.absentNames || ''
          });
        });
        khSheet.getRange(2, 1, khMatrix.length, khHeaders.length).setValues(khMatrix);
      }

      var finalUnitsCount = readSheetRows_(ss, 'Unit_Kokurikulum').length;
      var totalRemoved = removedAhli + removedUnits + removedKehadiran;
      return jsonOut_({
        status: 'success',
        removedDuplicates: totalRemoved,
        totalAhli: cleanAhli.length,
        totalUnits: finalUnitsCount,
        message: 'Segerak & pembersihan Google Sheet selesai (' + totalRemoved + ' rekod duplikasi dibersihkan, ' + cleanAhli.length + ' penyertaan ahli aktif).'
      });
    }

    if (action === 'CLEAR_ALL_DATA') {
      var keepProfile = data.keepSchoolProfile !== false;
      var clearTargets = [
        'Unit_Kokurikulum',
        'Laporan_OPR',
        'Takwim_Koku',
        'Silibus_Unit',
        'Carta_Unit',
        'Ahli_Jawatan',
        'Rekod_Kehadiran'
      ];
      if (!keepProfile) {
        clearTargets.push('Profil_Sekolah');
      }
      for (var ci2 = 0; ci2 < clearTargets.length; ci2++) {
        var cSh = ss.getSheetByName(clearTargets[ci2]);
        if (cSh && cSh.getLastRow() > 1) {
          cSh.getRange(2, 1, cSh.getLastRow() - 1, Math.max(cSh.getLastColumn(), 1)).clearContent();
        }
      }
      return jsonOut_({
        status: 'success',
        message: keepProfile
          ? 'Semua data murid, unit, kehadiran, laporan OPR, takwim dan silibus telah dipadam. Profil sekolah dikekalkan.'
          : 'Semua data dan profil sekolah telah dipadam sepenuhnya.'
      });
    }

    if (action === 'SAVE_SCHOOL_PROFILE') {
      var pSheet = getSheetOrCreate_(ss, 'Profil_Sekolah');
      var pHeaders = getSheetHeaders_(pSheet, DB_CONFIG.SHEETS.Profil_Sekolah);
      if (pHeaders.indexOf('headmasterName') === -1 && pHeaders.indexOf('namaGuruBesar') === -1 && pHeaders.indexOf('guruBesar') === -1) {
        pHeaders.push('headmasterName');
        pSheet.getRange(1, pHeaders.length).setValue('headmasterName');
      }
      var rawSLogo = String(data.schoolLogo || '').trim();
      var rawTLogo = String(data.ts25Logo || '').trim();
      var sLogo = preUploadedSLogo;
      var tLogo = preUploadedTLogo;
      if (rawSLogo.indexOf('/uploads/') === 0 || rawTLogo.indexOf('/uploads/') === 0) {
        var existingPRows = readSheetRows_(ss, 'Profil_Sekolah');
        var prevRow = existingPRows.length > 0 ? existingPRows[existingPRows.length - 1] : null;
        if (rawSLogo.indexOf('/uploads/') === 0 && prevRow) {
          sLogo = pickField_(prevRow, ['schoolLogo', 'logoSekolah']);
        }
        if (rawTLogo.indexOf('/uploads/') === 0 && prevRow) {
          tLogo = pickField_(prevRow, ['ts25Logo', 'logoTs25']);
        }
      }
      var pObj = {
        schoolName: String(data.schoolName || ''),
        schoolCode: String(data.schoolCode || ''),
        headmasterName: String(data.headmasterName || '').trim(),
        schoolLogo: sLogo,
        ts25Logo: tLogo
      };
      if (pSheet.getLastRow() > 2) {
        pSheet.getRange(3, 1, pSheet.getLastRow() - 2, Math.max(pHeaders.length, pSheet.getLastColumn())).clearContent();
      }
      var pRow = writeRowByHeaders_(pHeaders, pObj);
      pSheet.getRange(2, 1, 1, pRow.length).setValues([pRow]);
      return jsonOut_({ status: 'success', schoolProfile: pObj, message: 'Profil sekolah disimpan!' });
    }

    if (action === 'SAVE_REGISTRATION_SETTINGS') {
      var rSheet = ss.getSheetByName('Tetapan_Pendaftaran');
      if (!rSheet) {
        rSheet = ss.insertSheet('Tetapan_Pendaftaran');
        rSheet.getRange(1, 1, 1, 2).setValues([['key', 'value']]);
        rSheet.getRange(1, 1, 1, 2).setFontWeight('bold');
      }
      var rawRules = (data && data.unitRules && typeof data.unitRules === 'object') ? data.unitRules : {};
      var cleanRules = {};
      var rKeys = Object.keys(rawRules);
      for (var rk = 0; rk < rKeys.length; rk++) {
        var normRk = normalizeUnitKeyGas_(rKeys[rk]);
        var rv = rawRules[rKeys[rk]];
        if (!normRk || !rv || typeof rv !== 'object') continue;
        var qNum = Number(rv.quota || 0);
        var qLNum = Number(rv.quotaL || 0);
        var qPNum = Number(rv.quotaP || 0);
        cleanRules[normRk] = {
          enabled: Boolean(rv.enabled),
          quota: isFinite(qNum) && qNum > 0 ? Math.floor(qNum) : 0,
          quotaL: isFinite(qLNum) && qLNum > 0 ? Math.floor(qLNum) : 0,
          quotaP: isFinite(qPNum) && qPNum > 0 ? Math.floor(qPNum) : 0
        };
      }
      var allowedArr = Array.isArray(data && data.allowedStreams)
        ? data.allowedStreams.map(function (s) { return String(s || '').trim(); }).filter(Boolean)
        : ['Tahun 4'];
      var savedReg = {
        isOpen: Boolean(data && data.isOpen),
        allowedStreams: allowedArr.length > 0 ? allowedArr : ['Tahun 4'],
        lockAfterSubmit: !(data && data.lockAfterSubmit === false),
        allowRumahSukanEdit: Boolean(data && data.allowRumahSukanEdit),
        note: String((data && data.note) || '').trim(),
        unitRules: cleanRules
      };
      rSheet.getRange(2, 1, 1, 2).setValues([['registrationSettings', JSON.stringify(savedReg)]]);
      return jsonOut_({
        status: 'success',
        registrationSettings: savedReg,
        message: 'Tetapan pendaftaran kokurikulum disimpan!'
      });
    }

    if (action === 'PARENT_REGISTER_UNITS') {
      var pRegSettings = {
        isOpen: false,
        allowedStreams: ['Tahun 4'],
        lockAfterSubmit: true,
        allowRumahSukanEdit: true,
        note: '',
        unitRules: {}
      };
      var prSheet = ss.getSheetByName('Tetapan_Pendaftaran');
      if (prSheet && prSheet.getLastRow() >= 2) {
        var prVals = prSheet.getRange(2, 1, prSheet.getLastRow() - 1, 2).getValues();
        for (var pri = 0; pri < prVals.length; pri++) {
          if (String(prVals[pri][0] || '').trim() === 'registrationSettings' && prVals[pri][1]) {
            try {
              var parsedP = JSON.parse(String(prVals[pri][1]));
              if (parsedP && typeof parsedP === 'object') pRegSettings = parsedP;
            } catch (pe) {}
          }
        }
      }
      if (!pRegSettings.isOpen) {
        return jsonOut_({ status: 'error', message: 'Pendaftaran unit kokurikulum sedang ditutup oleh SU Kokurikulum.' });
      }
      var targetIc = cleanIdOrIcGas_(data && data.studentId).toLowerCase();
      if (!targetIc) {
        return jsonOut_({ status: 'error', message: 'Sila masukkan No. IC murid yang sah.' });
      }
      var currentAhli = dedupeAhliRows_(readSheetRows_(ss, 'Ahli_Jawatan')).rows;
      var studentRows = currentAhli.filter(function (a) {
        var aid = cleanIdOrIcGas_(a.studentId).toLowerCase();
        var aic = cleanIdOrIcGas_(a.noIc).toLowerCase();
        if (aid === targetIc || (aic && aic === targetIc)) return true;
        if (targetIc.length === 12 && targetIc.indexOf('0') === 0 && (aid === targetIc.slice(1) || aic === targetIc.slice(1))) return true;
        if (targetIc.length === 11 && (aid === '0' + targetIc || aic === '0' + targetIc)) return true;
        return false;
      });
      if (studentRows.length === 0) {
        return jsonOut_({ status: 'error', message: 'No. IC murid tidak ditemui dalam sistem sekolah. Sila hubungi guru.' });
      }
      var baseS = studentRows[0];
      var canonId = cleanIdOrIcGas_(baseS.noIc) || cleanIdOrIcGas_(baseS.studentId);
      var canonKey = canonId.toLowerCase();
      var sTahun = normalizeTahunGas_(baseS.tahun, baseS.kelas);
      var allowedList = Array.isArray(pRegSettings.allowedStreams) ? pRegSettings.allowedStreams : ['Tahun 4'];
      var isAllowedStream = allowedList.some(function (st) {
        return String(st || '').trim().toLowerCase() === sTahun.trim().toLowerCase();
      });
      if (allowedList.length > 0 && !isAllowedStream) {
        return jsonOut_({ status: 'error', message: 'Pendaftaran dalam talian hanya dibuka untuk aliran: ' + allowedList.join(', ') + '.' });
      }
      var existingCats = {};
      var existingByUk = {};
      for (var sri = 0; sri < studentRows.length; sri++) {
        var srUk = normalizeUnitKeyGas_(studentRows[sri].unit);
        if (!srUk || srUk === 'belum didaftar') continue;
        existingByUk[srUk] = studentRows[sri];
        if (studentRows[sri].kategori) existingCats[studentRows[sri].kategori] = true;
      }
      var hasReqRumah = !pRegSettings.allowRumahSukanEdit || Boolean(existingCats['Rumah Sukan']);
      if (
        pRegSettings.lockAfterSubmit !== false &&
        existingCats['Unit Beruniform'] &&
        existingCats['Kelab & Persatuan'] &&
        existingCats['Sukan & Permainan'] &&
        hasReqRumah
      ) {
        return jsonOut_({ status: 'error', message: 'Pendaftaran anak anda telah dikunci selepas dihantar. Sila hubungi guru jika perlu perubahan.' });
      }

      var rawUnitsObj = (data && data.units && typeof data.units === 'object') ? data.units : {};
      var catPairs = [
        ['Unit Beruniform', rawUnitsObj.beruniform],
        ['Kelab & Persatuan', rawUnitsObj.kelab],
        ['Sukan & Permainan', rawUnitsObj.sukan]
      ];
      if (pRegSettings.allowRumahSukanEdit) {
        catPairs.push(['Rumah Sukan', rawUnitsObj.rumah]);
      }
      var desired = [];
      var rulesMap = pRegSettings.unitRules || {};
      for (var cpi = 0; cpi < catPairs.length; cpi++) {
        var cKat = catPairs[cpi][0];
        var cUnit = String(catPairs[cpi][1] || '').trim().replace(/\\s+/g, ' ');
        if (!cUnit) continue;
        var cUk = normalizeUnitKeyGas_(cUnit);
        if (cUk === 'belum didaftar') continue;
        var rule = rulesMap[cUk];
        if (!rule || !rule.enabled) {
          return jsonOut_({ status: 'error', message: 'Unit "' + cUnit + '" tidak dibuka untuk pendaftaran.' });
        }
        var streamLabel = allowedList.length > 0 ? allowedList.join(', ') : 'Tahun 4';
        var sGender = resolveJantinaGas_(baseS.name, baseS.jantina);
        var enrolledSet = {};
        var enrolledLSet = {};
        var enrolledPSet = {};
        var enrolledCount = 0;
        var enrolledLCount = 0;
        var enrolledPCount = 0;
        for (var ai = 0; ai < currentAhli.length; ai++) {
          if (normalizeUnitKeyGas_(currentAhli[ai].unit) !== cUk) continue;
          var aTahunG = normalizeTahunGas_(currentAhli[ai].tahun, currentAhli[ai].kelas).trim().toLowerCase();
          var inTargetStream = allowedList.length === 0 || allowedList.some(function (st) {
            return String(st || '').trim().toLowerCase() === aTahunG;
          });
          if (!inTargetStream) continue;
          var eId = (cleanIdOrIcGas_(currentAhli[ai].noIc) || cleanIdOrIcGas_(currentAhli[ai].studentId)).toLowerCase();
          if (!eId || eId === canonKey || enrolledSet[eId]) continue;
          enrolledSet[eId] = true;
          enrolledCount++;
          var aGen = resolveJantinaGas_(currentAhli[ai].name, currentAhli[ai].jantina);
          if (aGen === 'P') {
            enrolledPSet[eId] = true;
            enrolledPCount++;
          } else {
            enrolledLSet[eId] = true;
            enrolledLCount++;
          }
        }
        var qLim = Number(rule.quota || 0);
        if (qLim > 0 && enrolledCount >= qLim) {
          return jsonOut_({ status: 'error', message: 'Maaf, kuota ' + streamLabel + ' bagi unit "' + cUnit + '" telah penuh (' + enrolledCount + '/' + qLim + '). Sila pilih unit lain.' });
        }
        var qLLim = Number(rule.quotaL || 0);
        var qPLim = Number(rule.quotaP || 0);
        if (sGender === 'L' && qLLim > 0 && enrolledLCount >= qLLim) {
          return jsonOut_({ status: 'error', message: 'Maaf, kuota Lelaki ' + streamLabel + ' bagi unit "' + cUnit + '" telah penuh (' + enrolledLCount + '/' + qLLim + '). Sila pilih unit lain.' });
        }
        if (sGender === 'P' && qPLim > 0 && enrolledPCount >= qPLim) {
          return jsonOut_({ status: 'error', message: 'Maaf, kuota Perempuan ' + streamLabel + ' bagi unit "' + cUnit + '" telah penuh (' + enrolledPCount + '/' + qPLim + '). Sila pilih unit lain.' });
        }
        desired.push({ kategori: cKat, unitName: cUnit, unitKey: cUk });
      }
      if (desired.length === 0) {
        return jsonOut_({ status: 'error', message: 'Sila pilih sekurang-kurangnya satu unit kokurikulum.' });
      }
      var updCatMap = {};
      for (var di2 = 0; di2 < desired.length; di2++) updCatMap[desired[di2].kategori] = true;
      var nextAhliRows = currentAhli.filter(function (a) {
        var aid2 = cleanIdOrIcGas_(a.studentId).toLowerCase();
        var aic2 = cleanIdOrIcGas_(a.noIc).toLowerCase();
        var sameS = aid2 === canonKey || (aic2 && aic2 === canonKey);
        if (!sameS) return true;
        var uk2 = normalizeUnitKeyGas_(a.unit);
        if (uk2 === 'belum didaftar') return false;
        if (a.kategori && updCatMap[a.kategori]) return false;
        return true;
      });
      for (var ni = 0; ni < desired.length; ni++) {
        var dItem = desired[ni];
        var prevMatch = existingByUk[dItem.unitKey];
        nextAhliRows.push({
          studentId: canonId,
          noIc: canonId,
          name: baseS.name,
          tahun: sTahun,
          kelas: baseS.kelas,
          unit: dItem.unitName,
          jawatan: (prevMatch && prevMatch.jawatan) ? prevMatch.jawatan : 'Ahli Aktif',
          skorJawatan: (prevMatch && prevMatch.skorJawatan) ? Number(prevMatch.skorJawatan) : 4,
          jantina: baseS.jantina || '',
          kategori: dItem.kategori
        });
      }
      writeCleanAhliSheet_(ss, nextAhliRows);
      return jsonOut_({ status: 'success', message: 'Pendaftaran unit kokurikulum berjaya disimpan sebagai Ahli Aktif (4 markah).' });
    }

    if (action === 'ADD_BORANG') {
      var bSheet = getSheetOrCreate_(ss, 'Borang_Koku');
      var bHeaders = getSheetHeaders_(bSheet, DB_CONFIG.SHEETS.Borang_Koku);
      var bTitle = String(data.title || '').trim();
      var bUrl = preUploadedBorangUrl || String(data.fileUrl || '').trim();
      if (!bTitle || !bUrl) {
        return jsonOut_({ status: 'error', message: 'Tajuk dan fail/pautan borang diperlukan.' });
      }
      if (!preUploadedBorangUrl && bUrl.indexOf('https://') !== 0 && bUrl.indexOf('http://') !== 0 && bUrl.indexOf('/assets/') !== 0) {
        return jsonOut_({ status: 'error', message: 'Pautan borang mestilah bermula dengan https:// atau http://.' });
      }
      var bId = String(data.id || ('borang-' + Date.now()));
      var bFileType = String(data.fileType || '').toLowerCase() === 'image' || /\\.(png|jpe?g|webp)(\\?|$)/i.test(String(data.fileName || bUrl)) ? 'image' : 'pdf';
      var bItem = {
        id: bId,
        code: String(data.code || '').trim(),
        title: bTitle,
        category: String(data.category || 'Lain-lain').trim(),
        description: String(data.description || '').trim(),
        fileUrl: bUrl,
        fileName: String(data.fileName || bTitle).trim(),
        fileType: bFileType,
        updatedAt: Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'dd/MM/yyyy')
      };
      var existingBRows = readSheetRows_(ss, 'Borang_Koku').filter(function (row) {
        return String(row.id || '') !== bId;
      });
      existingBRows.unshift(bItem);
      if (bSheet.getLastRow() > 1) {
        bSheet.getRange(2, 1, bSheet.getLastRow() - 1, Math.max(bHeaders.length, bSheet.getLastColumn())).clearContent();
      }
      var bMatrix = existingBRows.map(function (obj) { return writeRowByHeaders_(bHeaders, obj); });
      bSheet.getRange(2, 1, bMatrix.length, bHeaders.length).setValues(bMatrix);
      return jsonOut_({ status: 'success', borangItem: bItem, message: 'Borang baharu berjaya disimpan ke Google Sheets & Drive!' });
    }

    if (action === 'DELETE_BORANG') {
      var delBId = String(data.id || '').trim();
      var defaultIdsGas = {
        'default-r01-mssm': true,
        'default-r02-mssm': true,
        'default-kebenaran-ibubapa': true,
        'default-perakuan-kesihatan': true
      };
      if (!delBId || defaultIdsGas[delBId]) {
        return jsonOut_({ status: 'error', message: 'Borang rasmi terbina dalam tidak boleh dipadam.' });
      }
      var dbSheet = ss.getSheetByName('Borang_Koku');
      if (dbSheet && dbSheet.getLastRow() > 1) {
        var dbHeaders = getSheetHeaders_(dbSheet, DB_CONFIG.SHEETS.Borang_Koku);
        var keptBRows = readSheetRows_(ss, 'Borang_Koku').filter(function (row) {
          return String(row.id || '') !== delBId;
        });
        dbSheet.getRange(2, 1, dbSheet.getLastRow() - 1, Math.max(dbHeaders.length, dbSheet.getLastColumn())).clearContent();
        if (keptBRows.length > 0) {
          var keptMatrix = keptBRows.map(function (obj) { return writeRowByHeaders_(dbHeaders, obj); });
          dbSheet.getRange(2, 1, keptMatrix.length, dbHeaders.length).setValues(keptMatrix);
        }
      }
      return jsonOut_({ status: 'success', message: 'Borang berjaya dipadam.' });
    }

    if (action === 'SAVE_TAKWIM_SUKAN') {
      var tsSheet = getSheetOrCreate_(ss, 'Takwim_Sukan');
      var tsHeaders = getSheetHeaders_(tsSheet, DB_CONFIG.SHEETS.Takwim_Sukan);
      var tsYear = Math.floor(Number(data.year || 0));
      var tsTitle = String(data.title || '').trim();
      var tsUrl = preUploadedTakwimSukanUrl || String(data.fileUrl || '').trim();
      if (isNaN(tsYear) || tsYear < 2020 || tsYear > 2100) {
        return jsonOut_({ status: 'error', message: 'Tahun tidak sah. Sila masukkan tahun antara 2020 hingga 2100.' });
      }
      if (!tsTitle || !tsUrl) {
        return jsonOut_({ status: 'error', message: 'Tajuk dan fail/pautan takwim majlis sukan diperlukan.' });
      }
      if (!preUploadedTakwimSukanUrl && tsUrl.indexOf('https://') !== 0 && tsUrl.indexOf('http://') !== 0 && tsUrl.indexOf('/assets/') !== 0) {
        return jsonOut_({ status: 'error', message: 'Pautan takwim mestilah bermula dengan https:// atau http://.' });
      }
      var tsId = String(data.id || ('takwim-sukan-' + tsYear + '-' + Date.now()));
      var tsTypeHint = String(data.fileType || '').toLowerCase();
      var tsFileType = tsTypeHint === 'pdf' || /\\.pdf(\\?|$)/i.test(String(data.fileName || tsUrl)) ? 'pdf' : 'image';
      var tsItem = {
        id: tsId,
        year: tsYear,
        title: tsTitle,
        referenceNo: String(data.referenceNo || '').trim(),
        description: String(data.description || '').trim(),
        fileUrl: tsUrl,
        fileName: String(data.fileName || ('Takwim_Majlis_Sukan_' + tsYear)).trim(),
        fileType: tsFileType,
        updatedAt: Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'dd/MM/yyyy')
      };
      var existingTsRows = readSheetRows_(ss, 'Takwim_Sukan').filter(function (row) {
        return String(row.id || '') !== tsId && Number(row.year || 0) !== tsYear;
      });
      existingTsRows.unshift(tsItem);
      existingTsRows.sort(function (a, b) { return Number(b.year || 0) - Number(a.year || 0); });
      if (tsSheet.getLastRow() > 1) {
        tsSheet.getRange(2, 1, tsSheet.getLastRow() - 1, Math.max(tsHeaders.length, tsSheet.getLastColumn())).clearContent();
      }
      var tsMatrix = existingTsRows.map(function (obj) { return writeRowByHeaders_(tsHeaders, obj); });
      tsSheet.getRange(2, 1, tsMatrix.length, tsHeaders.length).setValues(tsMatrix);
      return jsonOut_({ status: 'success', takwimSukanItem: tsItem, message: 'Takwim Kejohanan Majlis Sukan Tahun ' + tsYear + ' berjaya disimpan ke Google Sheets & Drive!' });
    }

    if (action === 'DELETE_TAKWIM_SUKAN') {
      var delTsId = String(data.id || '').trim();
      if (!delTsId || delTsId === 'default-takwim-sukan-2027') {
        return jsonOut_({ status: 'error', message: 'Takwim rasmi terbina dalam tidak boleh dipadam.' });
      }
      var delTsSheet = ss.getSheetByName('Takwim_Sukan');
      if (delTsSheet && delTsSheet.getLastRow() > 1) {
        var delTsHeaders = getSheetHeaders_(delTsSheet, DB_CONFIG.SHEETS.Takwim_Sukan);
        var keptTsRows = readSheetRows_(ss, 'Takwim_Sukan').filter(function (row) {
          return String(row.id || '') !== delTsId;
        });
        delTsSheet.getRange(2, 1, delTsSheet.getLastRow() - 1, Math.max(delTsHeaders.length, delTsSheet.getLastColumn())).clearContent();
        if (keptTsRows.length > 0) {
          var keptTsMatrix = keptTsRows.map(function (obj) { return writeRowByHeaders_(delTsHeaders, obj); });
          delTsSheet.getRange(2, 1, keptTsMatrix.length, delTsHeaders.length).setValues(keptTsMatrix);
        }
      }
      return jsonOut_({ status: 'success', message: 'Takwim majlis sukan berjaya dipadam.' });
    }

    if (action === 'SAVE_UNIT_DOCUMENT') {
      var udSheet = getSheetOrCreate_(ss, 'Dokumen_Unit');
      var udHeaders = getSheetHeaders_(udSheet, DB_CONFIG.SHEETS.Dokumen_Unit);
      var udUnit = String(data.unit || '').trim();
      var udCat = String(data.category || '').trim().toLowerCase();
      var udTitle = String(data.title || '').trim();
      var udUrl = preUploadedUnitDocUrl || String(data.fileUrl || '').trim();
      if (!udUnit || !udTitle || !udUrl) {
        return jsonOut_({ status: 'error', message: 'Unit, tajuk dan fail/pautan dokumen diperlukan.' });
      }
      if (!preUploadedUnitDocUrl && udUrl.indexOf('https://') !== 0 && udUrl.indexOf('http://') !== 0 && udUrl.indexOf('/assets/') !== 0) {
        return jsonOut_({ status: 'error', message: 'Pautan dokumen mestilah bermula dengan https:// atau http://.' });
      }
      var udId = String(data.id || ('doc-' + udCat + '-' + Date.now()));
      var udFileType = String(data.fileType || '').toLowerCase() === 'image' || /\\.(png|jpe?g|webp)(\\?|$)/i.test(String(data.fileName || udUrl)) ? 'image' : 'pdf';
      var udItem = {
        id: udId,
        unit: udUnit,
        category: udCat,
        title: udTitle,
        description: String(data.description || '').trim(),
        fileUrl: udUrl,
        fileName: String(data.fileName || udTitle).trim(),
        fileType: udFileType,
        updatedAt: Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'dd/MM/yyyy')
      };
      var existingUdRows = readSheetRows_(ss, 'Dokumen_Unit').filter(function (row) {
        return String(row.id || '') !== udId;
      });
      existingUdRows.unshift(udItem);
      if (udSheet.getLastRow() > 1) {
        udSheet.getRange(2, 1, udSheet.getLastRow() - 1, Math.max(udHeaders.length, udSheet.getLastColumn())).clearContent();
      }
      var udMatrix = existingUdRows.map(function (obj) { return writeRowByHeaders_(udHeaders, obj); });
      udSheet.getRange(2, 1, udMatrix.length, udHeaders.length).setValues(udMatrix);
      return jsonOut_({ status: 'success', unitDocumentItem: udItem, message: 'Dokumen unit berjaya disimpan ke Google Sheets & Drive!' });
    }

    if (action === 'DELETE_UNIT_DOCUMENT') {
      var delUdId = String(data.id || '').trim();
      var delUdSheet = ss.getSheetByName('Dokumen_Unit');
      if (delUdSheet && delUdSheet.getLastRow() > 1) {
        var delUdHeaders = getSheetHeaders_(delUdSheet, DB_CONFIG.SHEETS.Dokumen_Unit);
        var keptUdRows = readSheetRows_(ss, 'Dokumen_Unit').filter(function (row) {
          return String(row.id || '') !== delUdId;
        });
        delUdSheet.getRange(2, 1, delUdSheet.getLastRow() - 1, Math.max(delUdHeaders.length, delUdSheet.getLastColumn())).clearContent();
        if (keptUdRows.length > 0) {
          var keptUdMatrix = keptUdRows.map(function (obj) { return writeRowByHeaders_(delUdHeaders, obj); });
          delUdSheet.getRange(2, 1, keptUdMatrix.length, delUdHeaders.length).setValues(keptUdMatrix);
        }
      }
      return jsonOut_({ status: 'success', message: 'Dokumen unit berjaya dipadam.' });
    }

    return jsonOut_({ status: 'error', message: 'Tindakan tidak dikenali: ' + action });
  } catch (err) {
    return jsonOut_({ status: 'error', message: String(err) });
  } finally {
    lock.releaseLock();
  }
}
`;
