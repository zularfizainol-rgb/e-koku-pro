import {
  AhliJawatan,
  BorangItem,
  EkokuDataset,
  KategoriUnit,
  KATEGORI_UNIT_LIST,
  LaporanOPR,
  RekodKehadiran,
  SchoolProfile,
  TakwimSukanItem,
  UnitCatalogItem,
  UnitDocumentCategory,
  UnitDocumentItem,
} from '../types/ekoku';
import {
  normalizeKategoriUnit,
  normalizeStudentIc,
  normalizeTahunLabel,
  normalizeUnitKey,
} from './unitCatalog';

const DEFAULT_PROFILE_SNAPSHOT: SchoolProfile = {
  schoolName: 'Sekolah Kebangsaan Taman Seri Ilmu (TS25)',
  schoolCode: 'BBA8201',
  headmasterName: '',
  schoolLogo: '',
  ts25Logo: '',
};

function upsertUnitInList(
  units: UnitCatalogItem[] | undefined,
  unitName?: string,
  kategori?: string
): UnitCatalogItem[] {
  const list = [...(units || [])];
  const cleanName = String(unitName || '').trim().replace(/\s+/g, ' ');
  const normKat = normalizeKategoriUnit(kategori);
  if (
    !cleanName ||
    !normKat ||
    cleanName === 'Semua Unit (Perhimpunan Sekolah)' ||
    cleanName.toLowerCase() === 'belum didaftar' ||
    cleanName.toLowerCase().startsWith('peringkat ')
  ) {
    return list;
  }
  const key = normalizeUnitKey(cleanName);
  const idx = list.findIndex((u) => normalizeUnitKey(u.name) === key);
  if (idx !== -1) {
    list[idx] = { name: cleanName, type: normKat };
  } else {
    list.push({ name: cleanName, type: normKat });
  }
  const order = new Map<KategoriUnit, number>(
    KATEGORI_UNIT_LIST.map((cat, i) => [cat, i])
  );
  return list.sort((a, b) => {
    const d = (order.get(a.type) ?? 99) - (order.get(b.type) ?? 99);
    return d !== 0 ? d : a.name.localeCompare(b.name, 'ms', { sensitivity: 'base' });
  });
}

export function applyDatasetMutation(
  prev: EkokuDataset,
  action: string,
  rawData: unknown,
  response?: Record<string, unknown>
): EkokuDataset {
  const data = (rawData || {}) as Record<string, any>;

  if (action === 'SAVE_SCHOOL_PROFILE') {
    const saved = (response?.schoolProfile as SchoolProfile | undefined) || (data as SchoolProfile);
    return {
      ...prev,
      schoolProfile: {
        schoolName: saved.schoolName || prev.schoolProfile?.schoolName || DEFAULT_PROFILE_SNAPSHOT.schoolName,
        schoolCode: saved.schoolCode || prev.schoolProfile?.schoolCode || DEFAULT_PROFILE_SNAPSHOT.schoolCode,
        headmasterName: saved.headmasterName ?? prev.schoolProfile?.headmasterName ?? '',
        schoolLogo: saved.schoolLogo ?? prev.schoolProfile?.schoolLogo ?? '',
        ts25Logo: saved.ts25Logo ?? prev.schoolProfile?.ts25Logo ?? '',
      },
    };
  }

  if (action === 'SUBMIT_REPORT') {
    const rawImgs = Array.isArray(response?.imageUrls)
      ? (response?.imageUrls as string[])
      : Array.isArray(data.customImages)
        ? (data.customImages as string[])
        : [];
    const imgUrls = Array.from({ length: 4 }, (_, i) => String(rawImgs[i] || ''));
    const rep: LaporanOPR = {
      id: Number(data.id) || Date.now(),
      reportCategory: data.reportCategory || 'Laporan Perjumpaan Mingguan',
      type: String(data.type || ''),
      unit: String(data.unit || ''),
      week: String(data.week || ''),
      date: String(data.date || ''),
      attendance: String(data.attendance || '-'),
      location: data.location ? String(data.location).trim() : undefined,
      administrator: data.administrator ? String(data.administrator).trim() : undefined,
      objective: data.objective ? String(data.objective).trim() : undefined,
      constraints: data.constraints ? String(data.constraints).trim() : undefined,
      participantCount: data.participantCount ? String(data.participantCount) : undefined,
      achievement: data.achievement ? String(data.achievement) : undefined,
      pikebm: String(data.pikebm || '-'),
      kbat: String(data.kbat || '-'),
      title: String(data.title || ''),
      summary: String(data.summary || ''),
      impact: String(data.impact || ''),
      teacher: String(data.teacher || ''),
      status: String(data.status || 'Menunggu Pengesahan'),
      verifiedBy: String(data.verifiedBy || ''),
      verifiedDate: String(data.verifiedDate || ''),
      customImages: imgUrls,
    };
    const nextReports = [rep, ...prev.reports.filter((r) => r.id !== rep.id)];
    const nextUnits =
      rep.reportCategory !== 'Laporan Pertandingan / Program'
        ? upsertUnitInList(prev.units, rep.unit, rep.type)
        : prev.units;
    return { ...prev, reports: nextReports, units: nextUnits };
  }

  if (action === 'UPDATE_REPORT') {
    const targetId = String(data.id);
    const rawImgs = Array.isArray(response?.imageUrls)
      ? (response?.imageUrls as string[])
      : Array.isArray(data.customImages)
        ? (data.customImages as string[])
        : [];
    const imgUrls = Array.from({ length: 4 }, (_, i) => String(rawImgs[i] || ''));
    let updatedUnit: { unit: string; type: string; isComp: boolean } | null = null;
    const nextReports = prev.reports.map((r) => {
      if (String(r.id) !== targetId) return r;
      const nextCat = String(data.reportCategory || r.reportCategory || 'Laporan Perjumpaan Mingguan');
      const nextUnit = String(data.unit ?? r.unit);
      const nextType = String(data.type ?? r.type);
      updatedUnit = {
        unit: nextUnit,
        type: nextType,
        isComp: nextCat === 'Laporan Pertandingan / Program',
      };
      return {
        ...r,
        reportCategory: nextCat,
        type: nextType,
        unit: nextUnit,
        week: String(data.week ?? r.week),
        date: String(data.date ?? r.date),
        attendance: String(data.attendance ?? r.attendance ?? '-'),
        location:
          data.location !== undefined
            ? String(data.location).trim() || undefined
            : r.location,
        administrator:
          data.administrator !== undefined
            ? String(data.administrator).trim() || undefined
            : r.administrator,
        objective:
          data.objective !== undefined
            ? String(data.objective).trim() || undefined
            : r.objective,
        constraints:
          data.constraints !== undefined
            ? String(data.constraints).trim() || undefined
            : r.constraints,
        participantCount: data.participantCount ? String(data.participantCount) : undefined,
        achievement: data.achievement ? String(data.achievement) : undefined,
        pikebm: String(data.pikebm ?? r.pikebm ?? '-'),
        kbat: String(data.kbat ?? r.kbat ?? '-'),
        title: String(data.title ?? r.title),
        summary: String(data.summary ?? r.summary),
        impact: String(data.impact ?? r.impact),
        teacher: String(data.teacher ?? r.teacher),
        customImages: imgUrls,
      };
    });
    const nextUnits =
      updatedUnit && !(updatedUnit as { isComp: boolean }).isComp
        ? upsertUnitInList(prev.units, (updatedUnit as { unit: string }).unit, (updatedUnit as { type: string }).type)
        : prev.units;
    return { ...prev, reports: nextReports, units: nextUnits };
  }

  if (action === 'DELETE_REPORT') {
    const targetId = String(data.id);
    return {
      ...prev,
      reports: prev.reports.filter((r) => String(r.id) !== targetId),
    };
  }

  if (action === 'VERIFY_REPORT') {
    return {
      ...prev,
      reports: prev.reports.map((r) =>
        String(r.id) === String(data.id)
          ? {
              ...r,
              status: 'Disahkan',
              verifiedBy: String(data.verifiedBy || 'GPK Kokurikulum'),
              verifiedDate: String(data.verifiedDate || new Date().toISOString().slice(0, 10)),
            }
          : r
      ),
    };
  }

  if (action === 'ADD_TAKWIM') {
    const newId = Number(response?.id || data.id) || Date.now();
    const nextTakwim = [
      ...prev.takwim,
      {
        id: newId,
        date: String(data.date || ''),
        title: String(data.title || ''),
        cat: String(data.cat || ''),
        status: String(data.status || 'Dirancang'),
        linkedId: data.linkedId ? Number(data.linkedId) : null,
      },
    ].sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')));
    return { ...prev, takwim: nextTakwim };
  }

  if (action === 'UPDATE_TAKWIM_STATUS') {
    return {
      ...prev,
      takwim: prev.takwim.map((item) => {
        const matchById = data.id != null && item.id != null && String(item.id) === String(data.id);
        const matchByKey = item.date === String(data.date || '') && item.title === String(data.title || '');
        return matchById || matchByKey
          ? { ...item, status: String(data.status || 'Dirancang') }
          : item;
      }),
    };
  }

  if (action === 'UPDATE_TAKWIM') {
    const origDate = String(data.origDate || data.date || '');
    const origTitle = String(data.origTitle || data.title || '');
    const nextTakwim = prev.takwim
      .map((item) => {
        const matchById = data.id != null && item.id != null && String(item.id) === String(data.id);
        const matchByKey = item.date === origDate && item.title === origTitle;
        if (!matchById && !matchByKey) return item;
        return {
          ...item,
          date: String(data.date || ''),
          title: String(data.title || ''),
          cat: String(data.cat || item.cat),
          status: String(data.status || 'Dirancang'),
          linkedId: data.linkedId ? Number(data.linkedId) : null,
        };
      })
      .sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')));
    return { ...prev, takwim: nextTakwim };
  }

  if (action === 'DELETE_TAKWIM') {
    const targetDate = String(data.date || '');
    const targetTitle = String(data.title || '');
    return {
      ...prev,
      takwim: prev.takwim.filter((item) => {
        const matchById = data.id != null && item.id != null && String(item.id) === String(data.id);
        const matchByKey = item.date === targetDate && item.title === targetTitle;
        return !(matchById || matchByKey);
      }),
    };
  }

  if (action === 'UPLOAD_CARTA') {
    const cleanUnit = String(data.unit || '');
    const unitKey = normalizeUnitKey(cleanUnit);
    const existingCarta = prev.carta.find((c) => normalizeUnitKey(c.unit) === unitKey);
    const fileUrl = String(
      response?.fileUrl || data.fileData || existingCarta?.fileUrl || ''
    );
    const updatedAt = String(
      response?.updatedAt || new Date().toLocaleDateString('ms-MY')
    );
    const nextRow = {
      unit: cleanUnit,
      fileUrl,
      fileName: String(data.fileName || existingCarta?.fileName || 'Carta'),
      updatedAt,
    };
    const nextCarta = existingCarta
      ? prev.carta.map((c) => (normalizeUnitKey(c.unit) === unitKey ? nextRow : c))
      : [...prev.carta, nextRow];
    return { ...prev, carta: nextCarta };
  }

  if (action === 'DELETE_CARTA') {
    const unitKey = normalizeUnitKey(String(data.unit || ''));
    return {
      ...prev,
      carta: prev.carta.filter((c) => normalizeUnitKey(c.unit) !== unitKey),
    };
  }

  if (action === 'SAVE_SILIBUS') {
    const cleanUnit = String(data.unit || '');
    const unitKey = normalizeUnitKey(cleanUnit);
    const existingPdf =
      prev.silibus.find((s) => normalizeUnitKey(s.unit) === unitKey && s.pdfUrl)?.pdfUrl || '';
    const pdfUrl = String(response?.pdfUrl ?? (data.removePdf ? '' : existingPdf));
    const kept = prev.silibus.filter((s) => normalizeUnitKey(s.unit) !== unitKey);
    const topics = Array.isArray(data.topics) ? data.topics : [];
    const added = topics.map((t: any) => ({
      unit: cleanUnit,
      week: String(t.week || ''),
      topic: String(t.topic || ''),
      skill: String(t.skill || ''),
      done: Boolean(t.done),
      pdfUrl,
    }));
    return { ...prev, silibus: [...kept, ...added] };
  }

  if (action === 'DELETE_SILIBUS') {
    const unitKey = normalizeUnitKey(String(data.unit || ''));
    const mode = String(data.mode || 'all');
    if (mode === 'pdf') {
      return {
        ...prev,
        silibus: prev.silibus.map((s) =>
          normalizeUnitKey(s.unit) === unitKey ? { ...s, pdfUrl: '' } : s
        ),
      };
    }
    return {
      ...prev,
      silibus: prev.silibus.filter((s) => normalizeUnitKey(s.unit) !== unitKey),
    };
  }

  if (action === 'SAVE_MEMBER' || action === 'SAVE_MEMBERS_BATCH') {
    const list = action === 'SAVE_MEMBERS_BATCH' ? (Array.isArray(rawData) ? rawData : []) : [data];
    const nextAhli: AhliJawatan[] = [...prev.ahli];
    const indexMap = new Map<string, number>();
    nextAhli.forEach((a, i) => {
      const sid = normalizeStudentIc(a.noIc || a.studentId).toLowerCase();
      const uk = normalizeUnitKey(a.unit);
      if (sid && uk) indexMap.set(`${sid}||${uk}`, i);
    });

    let nextUnits = prev.units;
    for (const item of list as Array<Record<string, any>>) {
      if (!item?.name || !item?.unit) continue;
      const cleanIc = normalizeStudentIc(item.noIc);
      const cleanSid = normalizeStudentIc(item.studentId);
      const targetId = cleanIc || cleanSid;
      if (!targetId) continue;
      const cleanUnit = String(item.unit).trim().replace(/\s+/g, ' ');
      const unitKey = normalizeUnitKey(cleanUnit);
      const mapKey = `${targetId.toLowerCase()}||${unitKey}`;
      let idx = indexMap.get(mapKey) ?? -1;
      if (idx === -1 && cleanSid && cleanSid.toLowerCase() !== targetId.toLowerCase()) {
        const legacyKey = `${cleanSid.toLowerCase()}||${unitKey}`;
        idx = indexMap.get(legacyKey) ?? -1;
        if (idx !== -1) {
          indexMap.delete(legacyKey);
          indexMap.set(mapKey, idx);
        }
      }
      const kelasVal = String(item.kelas || '').trim();
      const kategoriVal = item.kategori
        ? String(item.kategori).trim()
        : idx !== -1
          ? nextAhli[idx].kategori
          : undefined;
      const rec: AhliJawatan = {
        studentId: targetId,
        noIc: targetId,
        name: String(item.name).trim(),
        tahun: normalizeTahunLabel(item.tahun, kelasVal),
        kelas: kelasVal,
        kategori: kategoriVal,
        unit: cleanUnit,
        jawatan: String(item.jawatan || 'Ahli Aktif').trim(),
        skorJawatan: Number(item.skorJawatan || 4),
        jantina: item.jantina ? String(item.jantina).trim() : undefined,
      };
      if (idx !== -1) {
        nextAhli[idx] = rec;
      } else {
        indexMap.set(mapKey, nextAhli.length);
        nextAhli.push(rec);
      }
      if (rec.unit && rec.kategori) {
        nextUnits = upsertUnitInList(nextUnits, rec.unit, rec.kategori);
      }
    }
    return { ...prev, ahli: nextAhli, units: nextUnits };
  }

  if (action === 'DELETE_STUDENT' || action === 'DELETE_MEMBER') {
    const targetId = normalizeStudentIc(data.studentId).toLowerCase();
    const targetUnit = action === 'DELETE_MEMBER' ? normalizeUnitKey(data.unit) : '';
    const nextAhli = prev.ahli.filter((a) => {
      const rid = normalizeStudentIc(a.studentId).toLowerCase();
      const ric = normalizeStudentIc(a.noIc).toLowerCase();
      const matchStudent = rid === targetId || (Boolean(ric) && ric === targetId);
      if (targetUnit) {
        return !(matchStudent && normalizeUnitKey(a.unit) === targetUnit);
      }
      return !matchStudent;
    });
    return { ...prev, ahli: nextAhli };
  }

  if (action === 'SET_DEFAULT_JAWATAN_AKTIF') {
    const mode = data.mode === 'all' ? 'all' : 'legacy';
    const targetUnit =
      data.unit && String(data.unit).trim() && String(data.unit).trim() !== 'Semua'
        ? normalizeUnitKey(String(data.unit))
        : '';
    const nextAhli = prev.ahli.map((a) => {
      if (targetUnit && normalizeUnitKey(a.unit) !== targetUnit) return a;
      const cleaned = String(a.jawatan || '').trim().toLowerCase();
      const shouldUpdate =
        mode === 'all' || !cleaned || cleaned === '-' || cleaned === 'ahli biasa';
      if (!shouldUpdate) return a;
      if (a.jawatan === 'Ahli Aktif' && Number(a.skorJawatan) === 4) return a;
      return { ...a, jawatan: 'Ahli Aktif', skorJawatan: 4 };
    });
    return { ...prev, ahli: nextAhli };
  }

  if (action === 'SAVE_REGISTRATION_SETTINGS') {
    const rawRules = data?.unitRules && typeof data.unitRules === 'object' ? data.unitRules : {};
    const cleanRules: Record<string, { enabled: boolean; quota: number; quotaL: number; quotaP: number }> = {};
    for (const [k, v] of Object.entries(rawRules)) {
      const normKey = normalizeUnitKey(k);
      if (!normKey || !v || typeof v !== 'object') continue;
      const ruleObj = v as { enabled?: unknown; quota?: unknown; quotaL?: unknown; quotaP?: unknown };
      const q = Number(ruleObj.quota || 0);
      const qL = Number(ruleObj.quotaL || 0);
      const qP = Number(ruleObj.quotaP || 0);
      cleanRules[normKey] = {
        enabled: Boolean(ruleObj.enabled),
        quota: Number.isFinite(q) && q > 0 ? Math.floor(q) : 0,
        quotaL: Number.isFinite(qL) && qL > 0 ? Math.floor(qL) : 0,
        quotaP: Number.isFinite(qP) && qP > 0 ? Math.floor(qP) : 0,
      };
    }
    const allowed = Array.isArray(data?.allowedStreams)
      ? data.allowedStreams.map((s: unknown) => String(s || '').trim()).filter(Boolean)
      : ['Tahun 4'];
    return {
      ...prev,
      registrationSettings: {
        isOpen: Boolean(data?.isOpen),
        allowedStreams: allowed.length > 0 ? allowed : ['Tahun 4'],
        lockAfterSubmit: data?.lockAfterSubmit !== false,
        allowRumahSukanEdit: Boolean(data?.allowRumahSukanEdit),
        note: String(data?.note || '').trim(),
        unitRules: cleanRules,
      },
    };
  }

  if (action === 'PARENT_REGISTER_UNITS') {
    const rawId = normalizeStudentIc(data?.studentId).toLowerCase();
    const studentRows = prev.ahli.filter((a) => {
      const aid = normalizeStudentIc(a.studentId).toLowerCase();
      const aic = normalizeStudentIc(a.noIc).toLowerCase();
      if (aid === rawId || (aic && aic === rawId)) return true;
      if (rawId.length === 12 && rawId.startsWith('0') && (aid === rawId.slice(1) || aic === rawId.slice(1))) return true;
      if (rawId.length === 11 && (aid === `0${rawId}` || aic === `0${rawId}`)) return true;
      return false;
    });
    if (studentRows.length === 0) return prev;
    const baseStudent = studentRows[0];
    const canonicalId = normalizeStudentIc(baseStudent.noIc) || normalizeStudentIc(baseStudent.studentId);
    const canonicalKey = canonicalId.toLowerCase();
    const existingByUnitKey = new Map<string, AhliJawatan>();
    for (const r of studentRows) {
      const uk = normalizeUnitKey(r.unit);
      if (uk && uk !== 'belum didaftar') existingByUnitKey.set(uk, r);
    }
    const selObj = data?.units && typeof data.units === 'object' ? data.units : {};
    const desired: Array<{ kategori: KategoriUnit; unitName: string; unitKey: string }> = [];
    const pairs: Array<[KategoriUnit, unknown]> = [
      ['Unit Beruniform', selObj.beruniform],
      ['Kelab & Persatuan', selObj.kelab],
      ['Sukan & Permainan', selObj.sukan],
      ['Rumah Sukan', selObj.rumah],
    ];
    for (const [kategori, rawUnit] of pairs) {
      const unitName = String(rawUnit || '').trim().replace(/\s+/g, ' ');
      if (!unitName) continue;
      const unitKey = normalizeUnitKey(unitName);
      if (unitKey === 'belum didaftar') continue;
      desired.push({ kategori, unitName, unitKey });
    }
    if (desired.length === 0) return prev;
    const updatedCats = new Set<string>(desired.map((d) => d.kategori));
    const nextAhli = prev.ahli.filter((a) => {
      const aid = normalizeStudentIc(a.studentId).toLowerCase();
      const aic = normalizeStudentIc(a.noIc).toLowerCase();
      const sameS = aid === canonicalKey || (aic && aic === canonicalKey);
      if (!sameS) return true;
      const uk = normalizeUnitKey(a.unit);
      if (uk === 'belum didaftar') return false;
      if (a.kategori && updatedCats.has(a.kategori)) return false;
      return true;
    });
    for (const sel of desired) {
      const prevSame = existingByUnitKey.get(sel.unitKey);
      nextAhli.push({
        studentId: canonicalId,
        noIc: canonicalId,
        name: baseStudent.name,
        tahun: normalizeTahunLabel(baseStudent.tahun, baseStudent.kelas),
        kelas: baseStudent.kelas,
        kategori: sel.kategori,
        unit: sel.unitName,
        jawatan: prevSame?.jawatan || 'Ahli Aktif',
        skorJawatan: prevSame?.skorJawatan || 4,
        jantina: baseStudent.jantina,
      });
    }
    return { ...prev, ahli: nextAhli };
  }

  if (action === 'SAVE_ATTENDANCE') {
    const cleanUnit = String(data.unit || '').trim().replace(/\s+/g, ' ');
    const cleanWeek = String(data.week || '').trim();
    const unitKey = normalizeUnitKey(cleanUnit);
    const weekKey = cleanWeek.toLowerCase();
    const rec: RekodKehadiran = {
      unit: cleanUnit,
      week: cleanWeek,
      date: String(data.date || ''),
      totalAhli: Number(data.totalAhli || 0),
      totalHadir: Number(data.totalHadir || 0),
      absentIds: Array.isArray(data.absentIds)
        ? data.absentIds.map((id: unknown) => normalizeStudentIc(id as string)).filter(Boolean)
        : [],
      absentNames: Array.isArray(data.absentNames)
        ? data.absentNames.join(', ')
        : String(data.absentNames || ''),
    };
    const idx = prev.kehadiran.findIndex(
      (k) =>
        normalizeUnitKey(k.unit) === unitKey &&
        String(k.week || '').trim().toLowerCase() === weekKey
    );
    const nextKehadiran = [...prev.kehadiran];
    if (idx !== -1) nextKehadiran[idx] = rec;
    else nextKehadiran.push(rec);
    return { ...prev, kehadiran: nextKehadiran };
  }

  if (action === 'RESET_ATTENDANCE') {
    const mode = String(data.mode || 'single');
    if (mode === 'all') {
      return { ...prev, kehadiran: [] };
    }
    const unitKey = normalizeUnitKey(String(data.unit || ''));
    const weekKey = String(data.week || '').trim().toLowerCase();
    return {
      ...prev,
      kehadiran: prev.kehadiran.filter(
        (k) =>
          !(
            normalizeUnitKey(k.unit) === unitKey &&
            String(k.week || '').trim().toLowerCase() === weekKey
          )
      ),
    };
  }

  if (action === 'SAVE_UNIT') {
    return { ...prev, units: upsertUnitInList(prev.units, data.name, data.type) };
  }

  if (action === 'SAVE_UNITS') {
    const items = Array.isArray(rawData) ? rawData : [];
    let nextUnits = prev.units;
    for (const u of items as Array<{ name?: string; type?: string }>) {
      nextUnits = upsertUnitInList(nextUnits, u.name, u.type);
    }
    return { ...prev, units: nextUnits };
  }

  if (action === 'UPDATE_UNIT') {
    const oldKey = normalizeUnitKey(data.oldName);
    const newName = String(data.name || '').trim().replace(/\s+/g, ' ');
    const newType = normalizeKategoriUnit(data.type) || 'Kelab & Persatuan';
    const nextUnits = upsertUnitInList(
      (prev.units || []).filter((u) => normalizeUnitKey(u.name) !== oldKey),
      newName,
      newType
    );
    return {
      ...prev,
      units: nextUnits,
      ahli: prev.ahli.map((a) =>
        normalizeUnitKey(a.unit) === oldKey ? { ...a, unit: newName, kategori: newType } : a
      ),
      kehadiran: prev.kehadiran.map((k) =>
        normalizeUnitKey(k.unit) === oldKey ? { ...k, unit: newName } : k
      ),
      reports: prev.reports.map((r) =>
        r.reportCategory !== 'Laporan Pertandingan / Program' && normalizeUnitKey(r.unit) === oldKey
          ? { ...r, unit: newName, type: newType }
          : r
      ),
      silibus: prev.silibus.map((s) =>
        normalizeUnitKey(s.unit) === oldKey ? { ...s, unit: newName } : s
      ),
      carta: prev.carta.map((c) =>
        normalizeUnitKey(c.unit) === oldKey ? { ...c, unit: newName } : c
      ),
    };
  }

  if (action === 'DELETE_UNIT') {
    const targetKey = normalizeUnitKey(data.name);
    return {
      ...prev,
      units: (prev.units || []).filter((u) => normalizeUnitKey(u.name) !== targetKey),
    };
  }

  if (action === 'CLEAR_UNITS') {
    return { ...prev, units: [] };
  }

  if (action === 'CLEAR_ALL_DATA') {
    const keepSchool = data.keepSchoolProfile !== false;
    return {
      ...prev,
      schoolProfile: keepSchool ? prev.schoolProfile : { ...DEFAULT_PROFILE_SNAPSHOT },
      units: [],
      reports: [],
      takwim: [],
      silibus: [],
      carta: [],
      ahli: [],
      kehadiran: [],
    };
  }

  if (action === 'ADD_BORANG') {
    const savedItem = (response?.borangItem as BorangItem | undefined);
    const id = String(savedItem?.id || data.id || `borang-${Date.now()}`);
    const nextItem: BorangItem = {
      id,
      title: String(savedItem?.title || data.title || '').trim(),
      code: String(savedItem?.code || data.code || '').trim() || undefined,
      category: String(savedItem?.category || data.category || 'Lain-lain').trim(),
      description: String(savedItem?.description || data.description || '').trim() || undefined,
      fileUrl: String(savedItem?.fileUrl || data.fileUrl || data.fileData || '').trim(),
      fileName: String(savedItem?.fileName || data.fileName || 'Borang').trim(),
      fileType: (savedItem?.fileType || data.fileType) === 'image' ? 'image' : 'pdf',
      updatedAt: String(savedItem?.updatedAt || new Date().toLocaleDateString('ms-MY')),
    };
    const existing = Array.isArray(prev.borang) ? prev.borang : [];
    return {
      ...prev,
      borang: [nextItem, ...existing.filter((b) => b.id !== nextItem.id)],
    };
  }

  if (action === 'DELETE_BORANG') {
    const targetId = String(data.id || '');
    const existing = Array.isArray(prev.borang) ? prev.borang : [];
    return {
      ...prev,
      borang: existing.filter((b) => b.id !== targetId),
    };
  }

  if (action === 'SAVE_TAKWIM_SUKAN') {
    const savedItem = response?.takwimSukanItem as TakwimSukanItem | undefined;
    const id = String(savedItem?.id || data.id || `takwim-sukan-${Date.now()}`);
    const yearNum = Math.floor(Number(savedItem?.year || data.year || new Date().getFullYear()));
    const nextItem: TakwimSukanItem = {
      id,
      year: yearNum,
      title: String(savedItem?.title || data.title || '').trim(),
      referenceNo: String(savedItem?.referenceNo || data.referenceNo || '').trim() || undefined,
      description: String(savedItem?.description || data.description || '').trim() || undefined,
      fileUrl: String(savedItem?.fileUrl || data.fileUrl || data.fileData || '').trim(),
      fileName: String(savedItem?.fileName || data.fileName || `Takwim_Sukan_${yearNum}`).trim(),
      fileType: (savedItem?.fileType || data.fileType) === 'pdf' ? 'pdf' : 'image',
      updatedAt: String(savedItem?.updatedAt || new Date().toLocaleDateString('ms-MY')),
    };
    const existing = Array.isArray(prev.takwimSukan) ? prev.takwimSukan : [];
    const nextList = [
      nextItem,
      ...existing.filter((item) => item.id !== nextItem.id && item.year !== nextItem.year),
    ].sort((a, b) => b.year - a.year);
    return {
      ...prev,
      takwimSukan: nextList,
    };
  }

  if (action === 'DELETE_TAKWIM_SUKAN') {
    const targetId = String(data.id || '');
    const existing = Array.isArray(prev.takwimSukan) ? prev.takwimSukan : [];
    return {
      ...prev,
      takwimSukan: existing.filter((item) => item.id !== targetId),
    };
  }

  if (action === 'SAVE_UNIT_DOCUMENT') {
    const savedItem = response?.unitDocumentItem as UnitDocumentItem | undefined;
    const id = String(savedItem?.id || data.id || `doc-${Date.now()}`);
    const nextItem: UnitDocumentItem = {
      id,
      unit: String(savedItem?.unit || data.unit || '').trim(),
      category: String(savedItem?.category || data.category || 'minit') as UnitDocumentCategory,
      title: String(savedItem?.title || data.title || '').trim(),
      description: String(savedItem?.description || data.description || '').trim() || undefined,
      fileUrl: String(savedItem?.fileUrl || data.fileUrl || data.fileData || '').trim(),
      fileName: String(savedItem?.fileName || data.fileName || 'Dokumen').trim(),
      fileType: (savedItem?.fileType || data.fileType) === 'image' ? 'image' : 'pdf',
      updatedAt: String(savedItem?.updatedAt || new Date().toLocaleDateString('ms-MY')),
    };
    const existing = Array.isArray(prev.unitDocuments) ? prev.unitDocuments : [];
    return {
      ...prev,
      unitDocuments: [nextItem, ...existing.filter((item) => item.id !== nextItem.id)],
    };
  }

  if (action === 'DELETE_UNIT_DOCUMENT') {
    const targetId = String(data.id || '');
    const existing = Array.isArray(prev.unitDocuments) ? prev.unitDocuments : [];
    return {
      ...prev,
      unitDocuments: existing.filter((item) => item.id !== targetId),
    };
  }

  return prev;
}
