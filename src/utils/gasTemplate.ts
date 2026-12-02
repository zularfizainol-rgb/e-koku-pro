export const GAS_SCRIPT_TEMPLATE = `/**
 * SISTEM e-KOKU PRO 2026 — ENJIN GOOGLE APPS SCRIPT (Code.gs)
 * Pangkalan Data: Google Sheets + Google Drive
 * Sokongan pengisian serentak ramai guru menggunakan LockService.
 */

var DB_CONFIG = {
  SPREADSHEET_NAME: 'PANGKALAN_DATA_EKOKU_PRO_2026',
  DRIVE_FOLDER_NAME: 'ARKIB_FAIL_EKOKU_PRO_2026',
  SHEETS: {
    Laporan_OPR: [
      'id', 'reportCategory', 'type', 'unit', 'week', 'date',
      'attendance', 'participantCount', 'achievement', 'pikebm', 'kbat',
      'title', 'summary', 'impact', 'teacher', 'status',
      'verifiedBy', 'verifiedDate', 'img1', 'img2', 'img3', 'img4', 'img5', 'img6'
    ],
    Takwim_Koku: ['id', 'date', 'title', 'cat', 'status', 'linkedId'],
    Silibus_Unit: ['unit', 'week', 'topic', 'skill', 'done', 'pdfUrl'],
    Carta_Unit: ['unit', 'fileUrl', 'fileName', 'updatedAt'],
    Ahli_Jawatan: ['studentId', 'noIc', 'name', 'tahun', 'kelas', 'unit', 'jawatan', 'skorJawatan', 'jantina'],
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

function readSheetRows_(ss, sheetName) {
  var sheet = ss.getSheetByName(sheetName);
  if (!sheet || sheet.getLastRow() < 2) return [];
  var values = sheet.getDataRange().getValues();
  var headers = values[0];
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
      obj[headers[c]] = val;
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

    var ahli = readSheetRows_(ss, 'Ahli_Jawatan').map(function (a) {
      return {
        studentId: String(a.studentId || ''),
        noIc: a.noIc ? String(a.noIc) : undefined,
        name: String(a.name || ''),
        tahun: String(a.tahun || ''),
        kelas: String(a.kelas || ''),
        unit: String(a.unit || ''),
        jawatan: String(a.jawatan || 'Ahli Biasa'),
        skorJawatan: Number(a.skorJawatan || 2),
        jantina: a.jantina ? String(a.jantina) : undefined
      };
    });

    var kehadiran = readSheetRows_(ss, 'Rekod_Kehadiran').map(function (k) {
      var ids = String(k.absentIds || '').split(',').map(function (x) { return x.trim(); }).filter(Boolean);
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
    var schoolProfile = profilRows.length > 0 ? {
      schoolName: String(profilRows[0].schoolName || ''),
      schoolCode: String(profilRows[0].schoolCode || ''),
      schoolLogo: String(profilRows[0].schoolLogo || ''),
      ts25Logo: String(profilRows[0].ts25Logo || '')
    } : undefined;

    return jsonOut_({
      status: 'success',
      schoolProfile: schoolProfile,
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
      var incoming = action === 'SAVE_MEMBERS_BATCH' ? (Array.isArray(data) ? data : []) : [data];
      var mRows = readSheetRows_(ss, 'Ahli_Jawatan');
      for (var mi = 0; mi < incoming.length; mi++) {
        var item = incoming[mi];
        if (!item || !item.studentId || !item.name || !item.unit) continue;
        var matchIdx = -1;
        for (var ex = 0; ex < mRows.length; ex++) {
          if (String(mRows[ex].studentId) === String(item.studentId) && mRows[ex].unit === item.unit) {
            matchIdx = ex;
            break;
          }
        }
        var nextRec = {
          studentId: String(item.studentId).trim(),
          noIc: item.noIc ? String(item.noIc).trim() : (matchIdx !== -1 ? mRows[matchIdx].noIc || '' : ''),
          name: String(item.name).trim(),
          tahun: String(item.tahun || 'Tahun 6').trim(),
          kelas: String(item.kelas || '').trim(),
          unit: String(item.unit).trim(),
          jawatan: String(item.jawatan || 'Ahli Biasa').trim(),
          skorJawatan: Number(item.skorJawatan || 2),
          jantina: item.jantina ? String(item.jantina).trim() : ''
        };
        if (matchIdx !== -1) mRows[matchIdx] = nextRec;
        else mRows.push(nextRec);
      }
      if (mSheet.getLastRow() > 1) {
        mSheet.getRange(2, 1, mSheet.getLastRow() - 1, DB_CONFIG.SHEETS.Ahli_Jawatan.length).clearContent();
      }
      if (mRows.length > 0) {
        var mMatrix = mRows.map(function (obj) { return writeRowByHeaders_(DB_CONFIG.SHEETS.Ahli_Jawatan, obj); });
        mSheet.getRange(2, 1, mMatrix.length, DB_CONFIG.SHEETS.Ahli_Jawatan.length).setValues(mMatrix);
      }
      return jsonOut_({ status: 'success', message: 'Maklumat ahli & jawatan disimpan ke Google Sheets!' });
    }

    if (action === 'DELETE_STUDENT' || action === 'DELETE_MEMBER') {
      var dSheet = ss.getSheetByName('Ahli_Jawatan');
      var targetId = String(data.studentId || '').trim();
      var targetUnit = action === 'DELETE_MEMBER' ? String(data.unit || '').trim() : '';
      var remaining = readSheetRows_(ss, 'Ahli_Jawatan').filter(function (a) {
        if (targetUnit) {
          return !(String(a.studentId) === targetId && a.unit === targetUnit);
        }
        return String(a.studentId) !== targetId;
      });
      if (dSheet.getLastRow() > 1) {
        dSheet.getRange(2, 1, dSheet.getLastRow() - 1, DB_CONFIG.SHEETS.Ahli_Jawatan.length).clearContent();
      }
      if (remaining.length > 0) {
        var dMatrix = remaining.map(function (obj) { return writeRowByHeaders_(DB_CONFIG.SHEETS.Ahli_Jawatan, obj); });
        dSheet.getRange(2, 1, dMatrix.length, DB_CONFIG.SHEETS.Ahli_Jawatan.length).setValues(dMatrix);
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
      var pRow = writeRowByHeaders_(DB_CONFIG.SHEETS.Profil_Sekolah, pObj);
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
