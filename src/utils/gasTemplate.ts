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
      'verifiedBy', 'verifiedDate', 'img1', 'img2', 'img3', 'img4', 'img5', 'img6'
    ],
    Takwim_Koku: ['id', 'date', 'title', 'cat', 'status', 'linkedId'],
    Silibus_Unit: ['unit', 'week', 'topic', 'skill', 'done', 'pdfUrl'],
    Carta_Unit: ['unit', 'fileUrl', 'fileName', 'updatedAt'],
    Ahli_Jawatan: ['studentId', 'noIc', 'name', 'tahun', 'kelas', 'unit', 'jawatan', 'skorJawatan', 'jantina', 'kategori'],
    Rekod_Kehadiran: ['unit', 'week', 'date', 'totalAhli', 'totalHadir', 'absentIds', 'absentNames'],
    Profil_Sekolah: ['schoolName', 'schoolCode', 'schoolLogo', 'ts25Logo']
  }
};

/**
 * Jalankan fungsi ini SEKALI di editor Apps Script (Run > setupDatabase)
 * untuk mencipta Google Sheet, semua helaian, dan folder Drive secara automatik.
 */
function setupDatabase() {
  var ss = getOrCreateSpreadsheet_();
  getOrCreateDriveFolder_();
  return {
    spreadsheetUrl: ss.getUrl(),
    spreadsheetId: ss.getId()
  };
}

function getOrCreateSpreadsheet_() {
  var props = PropertiesService.getScriptProperties();
  var ssId = props.getProperty('SPREADSHEET_ID');
  var ss = null;

  if (ssId) {
    try {
      ss = SpreadsheetApp.openById(ssId);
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
    var name = sheetNames[i];
    var headers = DB_CONFIG.SHEETS[name];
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
  }

  var defaultSheet = ss.getSheetByName('Sheet1');
  if (defaultSheet && ss.getSheets().length > 1 && defaultSheet.getLastRow() === 0) {
    ss.deleteSheet(defaultSheet);
  }

  return ss;
}

function getOrCreateDriveFolder_() {
  var props = PropertiesService.getScriptProperties();
  var folderId = props.getProperty('DRIVE_FOLDER_ID');
  if (folderId) {
    try {
      return DriveApp.getFolderById(folderId);
    } catch (e) {}
  }
  var folders = DriveApp.getFoldersByName(DB_CONFIG.DRIVE_FOLDER_NAME);
  var folder = folders.hasNext()
    ? folders.next()
    : DriveApp.createFolder(DB_CONFIG.DRIVE_FOLDER_NAME);
  props.setProperty('DRIVE_FOLDER_ID', folder.getId());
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
    if (nName === 'Semua Unit (Perhimpunan Sekolah)' || nName.toLowerCase().indexOf('peringkat ') === 0) continue;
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

function doGet() {
  try {
    var ss = getOrCreateSpreadsheet_();

    var units = readSheetRows_(ss, 'Unit_Kokurikulum').map(function (u) {
      return {
        name: pickField_(u, ['name', 'namaUnit', 'unit']),
        type: normalizeKategoriGas_(pickField_(u, ['type', 'kategori', 'kategoriUnit', 'jenis'])) || 'Kelab & Persatuan'
      };
    }).filter(function (u) { return Boolean(u.name); });

    var rawReports = readSheetRows_(ss, 'Laporan_OPR').map(function (r) {
      return {
        id: Number(r.id) || Date.now(),
        reportCategory: String(r.reportCategory || 'Laporan Perjumpaan Mingguan'),
        type: String(r.type || ''),
        unit: String(r.unit || ''),
        week: String(r.week || ''),
        date: String(r.date || ''),
        attendance: String(r.attendance || ''),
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
          String(r.img1 || ''), String(r.img2 || ''), String(r.img3 || ''),
          String(r.img4 || ''), String(r.img5 || ''), String(r.img6 || '')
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

    var rawAhli = readSheetRows_(ss, 'Ahli_Jawatan');
    var ahli = [];
    var idAliasMap = {};
    for (var ai = 0; ai < rawAhli.length; ai++) {
      var a = rawAhli[ai];
      var sNoIc = cleanIdOrIcGas_(pickField_(a, ['noIc', 'ic', 'nokp', 'nokadpengenalan', 'mykid']));
      var rawSid = cleanIdOrIcGas_(pickField_(a, ['studentId', 'idMurid', 'noApdm', 'apdm', 'id']));
      var sId = sNoIc || rawSid;
      var resolvedIc = sNoIc || rawSid;
      if (rawSid && sId && rawSid.toLowerCase() !== sId.toLowerCase()) {
        idAliasMap[rawSid.toLowerCase()] = sId;
      }
      var sName = pickField_(a, ['name', 'namaMurid', 'namaPenuh', 'nama']);
      var sKelas = pickField_(a, ['kelas', 'class']);
      var sTahun = normalizeTahunGas_(pickField_(a, ['tahun', 'aliran', 'darjah', 'tingkatan']), sKelas);
      var sJantina = pickField_(a, ['jantina', 'gender']);
      var singleUnit = pickField_(a, ['unit', 'unitKokurikulum', 'namaUnit']).replace(/\\s+/g, ' ');
      if (singleUnit) {
        ahli.push({
          studentId: sId,
          noIc: resolvedIc || undefined,
          name: sName,
          tahun: sTahun,
          kelas: sKelas,
          kategori: normalizeKategoriGas_(pickField_(a, ['kategori', 'kategoriUnit', 'unitUtama', 'jenis'])) || undefined,
          unit: singleUnit,
          jawatan: pickField_(a, ['jawatan', 'jawatanUnit']) || 'Ahli Biasa',
          skorJawatan: Number(a.skorJawatan || 2),
          jantina: sJantina || undefined
        });
      } else {
        // Support wide 4-unit rows pasted directly inside Ahli_Jawatan Google Sheet
        var pairs = [
          { cat: 'Unit Beruniform', uKeys: ['unitBeruniform', 'beruniform', 'badanBeruniform', 'pbb'], jKeys: ['jawatanBeruniform', 'jawatanPbb'] },
          { cat: 'Kelab & Persatuan', uKeys: ['kelabPersatuan', 'kelabDanPersatuan', 'kelab', 'persatuan'], jKeys: ['jawatanKelab', 'jawatanPersatuan'] },
          { cat: 'Sukan & Permainan', uKeys: ['sukanPermainan', 'sukanDanPermainan', 'sukan', 'permainan'], jKeys: ['jawatanSukan', 'jawatanPermainan'] },
          { cat: 'Rumah Sukan', uKeys: ['rumahSukan', 'rumah'], jKeys: ['jawatanRumahSukan', 'jawatanRumah'] }
        ];
        for (var pi = 0; pi < pairs.length; pi++) {
          var uVal = pickField_(a, pairs[pi].uKeys).replace(/\\s+/g, ' ');
          if (uVal) {
            ahli.push({
              studentId: sId,
              noIc: resolvedIc || undefined,
              name: sName,
              tahun: sTahun,
              kelas: sKelas,
              kategori: pairs[pi].cat,
              unit: uVal,
              jawatan: pickField_(a, pairs[pi].jKeys) || 'Ahli Biasa',
              skorJawatan: Number(a.skorJawatan || 2),
              jantina: sJantina || undefined
            });
          }
        }
      }
    }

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

    var kehadiran = readSheetRows_(ss, 'Rekod_Kehadiran').map(function (k) {
      var ids = String(k.absentIds || '').split(',').map(function (x) {
        var norm = cleanIdOrIcGas_(x);
        return idAliasMap[norm.toLowerCase()] || norm;
      }).filter(Boolean);
      return {
        unit: String(k.unit || ''),
        week: String(k.week || ''),
        date: String(k.date || ''),
        totalAhli: Number(k.totalAhli || 0),
        totalHadir: Number(k.totalHadir || 0),
        absentIds: ids,
        absentNames: String(k.absentNames || '')
      };
    });

    var profilRows = readSheetRows_(ss, 'Profil_Sekolah');
    var pRow0 = profilRows.length > 0 ? profilRows[0] : null;
    var pName = pRow0 ? pickField_(pRow0, ['schoolName', 'namaSekolah', 'sekolah']) : '';
    var pCode = pRow0 ? pickField_(pRow0, ['schoolCode', 'kodSekolah', 'kod']) : '';
    var pSLogo = pRow0 ? pickField_(pRow0, ['schoolLogo', 'logoSekolah']) : '';
    var pTLogo = pRow0 ? pickField_(pRow0, ['ts25Logo', 'logoTs25']) : '';
    var schoolProfile = (pName || pCode || pSLogo || pTLogo) ? {
      schoolName: pName,
      schoolCode: pCode,
      schoolLogo: pSLogo,
      ts25Logo: pTLogo
    } : undefined;

    return jsonOut_({
      status: 'success',
      schoolProfile: schoolProfile,
      units: units,
      reports: rawReports,
      takwim: takwim,
      silibus: silibus,
      carta: carta,
      ahli: ahli,
      kehadiran: kehadiran
    });
  } catch (err) {
    return jsonOut_({ status: 'error', message: String(err) });
  }
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    var body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    var action = body.action;
    var data = body.data || {};
    var ss = getOrCreateSpreadsheet_();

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
      var sheet = ss.getSheetByName('Laporan_OPR');
      var headers = DB_CONFIG.SHEETS.Laporan_OPR;
      var imgs = [];
      for (var i = 0; i < 6; i++) {
        var rawImg = (data.customImages && data.customImages[i]) || '';
        imgs.push(saveBase64ToDrive_(rawImg, (data.unit || 'Unit') + '_' + (data.week || 'W') + '_Img' + (i + 1)));
      }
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
        img1: imgs[0], img2: imgs[1], img3: imgs[2],
        img4: imgs[3], img5: imgs[4], img6: imgs[5]
      };
      sheet.appendRow(writeRowByHeaders_(headers, rowObj));
      if (rowObj.reportCategory !== 'Laporan Pertandingan / Program') {
        upsertUnitsInSheet_(ss, [{ name: rowObj.unit, type: rowObj.type }]);
      }
      return jsonOut_({ status: 'success', message: 'Laporan & gambar disimpan ke Google Sheets & Drive!', imageUrls: imgs });
    }

    if (action === 'VERIFY_REPORT') {
      var vSheet = ss.getSheetByName('Laporan_OPR');
      var vRows = readSheetRows_(ss, 'Laporan_OPR');
      for (var vi = 0; vi < vRows.length; vi++) {
        if (String(vRows[vi].id) === String(data.id)) {
          vSheet.getRange(vi + 2, 16).setValue('Disahkan');
          vSheet.getRange(vi + 2, 17).setValue(String(data.verifiedBy || 'GPK Kokurikulum'));
          vSheet.getRange(vi + 2, 18).setValue(String(data.verifiedDate || Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd')));
          break;
        }
      }
      return jsonOut_({ status: 'success', message: 'Pengesahan digital direkodkan!' });
    }

    if (action === 'ADD_TAKWIM') {
      var tSheet = ss.getSheetByName('Takwim_Koku');
      tSheet.appendRow(writeRowByHeaders_(DB_CONFIG.SHEETS.Takwim_Koku, {
        id: Date.now(),
        date: String(data.date || ''),
        title: String(data.title || ''),
        cat: String(data.cat || ''),
        status: String(data.status || 'Dirancang'),
        linkedId: data.linkedId ? Number(data.linkedId) : ''
      }));
      return jsonOut_({ status: 'success', message: 'Takwim dikemas kini!' });
    }

    if (action === 'UPDATE_TAKWIM_STATUS') {
      var tsSheet = ss.getSheetByName('Takwim_Koku');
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

    if (action === 'UPLOAD_CARTA') {
      var cSheet = ss.getSheetByName('Carta_Unit');
      var fileUrl = saveBase64ToDrive_(data.fileData, 'Carta_' + data.unit + '_' + (data.fileName || 'carta'));
      var updatedAt = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'dd/MM/yyyy');
      var cRows = readSheetRows_(ss, 'Carta_Unit');
      var foundIdx = -1;
      for (var ci = 0; ci < cRows.length; ci++) {
        if (cRows[ci].unit === data.unit) { foundIdx = ci; break; }
      }
      var cRow = writeRowByHeaders_(DB_CONFIG.SHEETS.Carta_Unit, {
        unit: data.unit,
        fileUrl: fileUrl,
        fileName: data.fileName || 'Carta',
        updatedAt: updatedAt
      });
      if (foundIdx !== -1) {
        cSheet.getRange(foundIdx + 2, 1, 1, cRow.length).setValues([cRow]);
      } else {
        cSheet.appendRow(cRow);
      }
      return jsonOut_({ status: 'success', fileUrl: fileUrl });
    }

    if (action === 'SAVE_SILIBUS') {
      var sSheet = ss.getSheetByName('Silibus_Unit');
      var existingS = readSheetRows_(ss, 'Silibus_Unit');
      var pdfUrl = '';
      if (data.pdfData && String(data.pdfData).indexOf('data:') === 0) {
        pdfUrl = saveBase64ToDrive_(data.pdfData, 'Silibus_' + data.unit + '_' + (data.pdfName || 'dokumen'));
      } else {
        for (var si = 0; si < existingS.length; si++) {
          if (existingS[si].unit === data.unit && existingS[si].pdfUrl) {
            pdfUrl = String(existingS[si].pdfUrl);
            break;
          }
        }
      }
      var kept = existingS.filter(function (row) { return row.unit !== data.unit; });
      var topics = data.topics || [];
      for (var tp = 0; tp < topics.length; tp++) {
        kept.push({
          unit: data.unit,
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

    if (action === 'SAVE_MEMBER' || action === 'SAVE_MEMBERS_BATCH') {
      var mSheet = ss.getSheetByName('Ahli_Jawatan');
      var mHeaders = getSheetHeaders_(mSheet, DB_CONFIG.SHEETS.Ahli_Jawatan);
      var incoming = action === 'SAVE_MEMBERS_BATCH' ? (Array.isArray(data) ? data : []) : [data];
      var mRows = readSheetRows_(ss, 'Ahli_Jawatan');
      var existingIdxMap = {};
      for (var ex = 0; ex < mRows.length; ex++) {
        var exIc = cleanIdOrIcGas_(mRows[ex].noIc);
        var exSid = cleanIdOrIcGas_(mRows[ex].studentId);
        var exResolved = exIc || exSid;
        var exUnit = normalizeUnitKeyGas_(mRows[ex].unit);
        if (exResolved && exUnit) {
          mRows[ex].studentId = exResolved;
          mRows[ex].noIc = exResolved;
          existingIdxMap[exResolved.toLowerCase() + '||' + exUnit] = ex;
          if (exSid && exSid.toLowerCase() !== exResolved.toLowerCase()) {
            existingIdxMap[exSid.toLowerCase() + '||' + exUnit] = ex;
          }
        }
      }
      var discoveredUnits = [];
      for (var mi = 0; mi < incoming.length; mi++) {
        var item = incoming[mi];
        if (!item || !item.name || !item.unit) continue;
        var itemNoIc = cleanIdOrIcGas_(item.noIc);
        var itemSid = cleanIdOrIcGas_(item.studentId);
        var cleanId = itemNoIc || itemSid;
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
          name: String(item.name).trim(),
          tahun: normalizeTahunGas_(item.tahun, cleanKelas),
          kelas: cleanKelas,
          unit: cleanUnit,
          jawatan: String(item.jawatan || 'Ahli Biasa').trim(),
          skorJawatan: Number(item.skorJawatan || 2),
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
      if (mSheet.getLastRow() > 1) {
        mSheet.getRange(2, 1, mSheet.getLastRow() - 1, Math.max(mHeaders.length, mSheet.getLastColumn())).clearContent();
      }
      if (mRows.length > 0) {
        var sidCol = mHeaders.indexOf('studentId') + 1;
        var icCol = mHeaders.indexOf('noIc') + 1;
        if (sidCol > 0) mSheet.getRange(2, sidCol, mRows.length, 1).setNumberFormat('@');
        if (icCol > 0) mSheet.getRange(2, icCol, mRows.length, 1).setNumberFormat('@');
        var mMatrix = mRows.map(function (obj) { return writeRowByHeaders_(mHeaders, obj); });
        mSheet.getRange(2, 1, mMatrix.length, mHeaders.length).setValues(mMatrix);
      }
      upsertUnitsInSheet_(ss, discoveredUnits);
      return jsonOut_({ status: 'success', message: 'Maklumat ahli & jawatan disimpan ke Google Sheets!' });
    }

    if (action === 'DELETE_STUDENT' || action === 'DELETE_MEMBER') {
      var dSheet = ss.getSheetByName('Ahli_Jawatan');
      var dHeaders = getSheetHeaders_(dSheet, DB_CONFIG.SHEETS.Ahli_Jawatan);
      var targetId = cleanIdOrIcGas_(data.studentId).toLowerCase();
      var targetUnit = action === 'DELETE_MEMBER' ? normalizeUnitKeyGas_(data.unit) : '';
      var remaining = readSheetRows_(ss, 'Ahli_Jawatan').filter(function (a) {
        var rowId = cleanIdOrIcGas_(a.studentId).toLowerCase();
        var rowIc = cleanIdOrIcGas_(a.noIc).toLowerCase();
        var matchStudent = rowId === targetId || (rowIc && rowIc === targetId);
        if (targetUnit) {
          return !(matchStudent && normalizeUnitKeyGas_(a.unit) === targetUnit);
        }
        return !matchStudent;
      });
      if (dSheet.getLastRow() > 1) {
        dSheet.getRange(2, 1, dSheet.getLastRow() - 1, Math.max(dHeaders.length, dSheet.getLastColumn())).clearContent();
      }
      if (remaining.length > 0) {
        var dSidCol = dHeaders.indexOf('studentId') + 1;
        var dIcCol = dHeaders.indexOf('noIc') + 1;
        if (dSidCol > 0) dSheet.getRange(2, dSidCol, remaining.length, 1).setNumberFormat('@');
        if (dIcCol > 0) dSheet.getRange(2, dIcCol, remaining.length, 1).setNumberFormat('@');
        var dMatrix = remaining.map(function (obj) { return writeRowByHeaders_(dHeaders, obj); });
        dSheet.getRange(2, 1, dMatrix.length, dHeaders.length).setValues(dMatrix);
      }
      return jsonOut_({ status: 'success', message: 'Rekod berjaya dipadam.' });
    }

    if (action === 'SAVE_ATTENDANCE') {
      var kSheet = ss.getSheetByName('Rekod_Kehadiran');
      var kRows = readSheetRows_(ss, 'Rekod_Kehadiran');
      var kIdx = -1;
      for (var ki = 0; ki < kRows.length; ki++) {
        if (kRows[ki].unit === data.unit && kRows[ki].week === data.week) { kIdx = ki; break; }
      }
      var kObj = {
        unit: String(data.unit || ''),
        week: String(data.week || ''),
        date: String(data.date || ''),
        totalAhli: Number(data.totalAhli || 0),
        totalHadir: Number(data.totalHadir || 0),
        absentIds: Array.isArray(data.absentIds) ? data.absentIds.join(', ') : String(data.absentIds || ''),
        absentNames: Array.isArray(data.absentNames) ? data.absentNames.join(', ') : String(data.absentNames || '')
      };
      var kRow = writeRowByHeaders_(DB_CONFIG.SHEETS.Rekod_Kehadiran, kObj);
      if (kIdx !== -1) {
        kSheet.getRange(kIdx + 2, 1, 1, kRow.length).setValues([kRow]);
      } else {
        kSheet.appendRow(kRow);
      }
      return jsonOut_({ status: 'success', message: 'Rekod kehadiran disimpan!' });
    }

    if (action === 'SAVE_SCHOOL_PROFILE') {
      var pSheet = ss.getSheetByName('Profil_Sekolah');
      var pHeaders = getSheetHeaders_(pSheet, DB_CONFIG.SHEETS.Profil_Sekolah);
      var rawSLogo = String(data.schoolLogo || '');
      var rawTLogo = String(data.ts25Logo || '');
      var sLogo = rawSLogo && rawSLogo.length <= 45000 ? rawSLogo : saveBase64ToDrive_(rawSLogo, 'logo_sekolah');
      var tLogo = rawTLogo && rawTLogo.length <= 45000 ? rawTLogo : saveBase64ToDrive_(rawTLogo, 'logo_ts25');
      var pObj = {
        schoolName: String(data.schoolName || ''),
        schoolCode: String(data.schoolCode || ''),
        schoolLogo: sLogo,
        ts25Logo: tLogo
      };
      var pRow = writeRowByHeaders_(pHeaders, pObj);
      if (pSheet.getLastRow() > 1) {
        pSheet.getRange(2, 1, 1, pRow.length).setValues([pRow]);
      } else {
        pSheet.appendRow(pRow);
      }
      return jsonOut_({ status: 'success', schoolProfile: pObj, message: 'Profil sekolah disimpan!' });
    }

    return jsonOut_({ status: 'error', message: 'Tindakan tidak dikenali: ' + action });
  } catch (err) {
    return jsonOut_({ status: 'error', message: String(err) });
  } finally {
    lock.releaseLock();
  }
}
`;
