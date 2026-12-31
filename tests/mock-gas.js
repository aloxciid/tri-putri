/* Tiruan sederhana layanan Google Apps Script untuk pengujian lokal (Node). */
'use strict';
const crypto = require('crypto');

function buatGas(opsi) {
  opsi = opsi || {};
  const TZ = 'Asia/Makassar';
  let idSeq = 0;
  const idBaru = (p) => (p || 'id') + '_' + (++idSeq) + '_' + crypto.randomBytes(8).toString('hex');

  // ---------- Spreadsheet ----------
  class Range {
    constructor(sh, r, c, nr, nc) { Object.assign(this, { sh, r, c, nr, nc }); }
    getRow() { return this.r; }
    createTextFinder(teks) {
      const rg = this, f = { matchEntireCell: () => f, matchCase: () => f, findNext: () => {
        for (let i = 0; i < rg.nr; i++) for (let j = 0; j < rg.nc; j++) {
          const v = (rg.sh.data[rg.r - 1 + i] || [])[rg.c - 1 + j];
          if (String(v === undefined ? '' : v) === teks) return new Range(rg.sh, rg.r + i, rg.c + j, 1, 1);
        }
        return null;
      } };
      return f;
    }
    getValues() {
      opsi.dibaca = (opsi.dibaca || 0) + this.nr * this.nc;
      const out = [];
      for (let i = 0; i < this.nr; i++) {
        const row = [];
        for (let j = 0; j < this.nc; j++) {
          const v = (this.sh.data[this.r - 1 + i] || [])[this.c - 1 + j];
          row.push(v === undefined ? '' : v);
        }
        out.push(row);
      }
      return out;
    }
    setValues(vals) {
      if (vals.length !== this.nr || vals[0].length !== this.nc) throw new Error('Ukuran setValues tidak cocok');
      if (this.r - 1 + this.nr > this.sh.maxRows) throw new Error('The coordinates of the range are outside the dimensions of the sheet.');
      for (let i = 0; i < this.nr; i++) {
        const ri = this.r - 1 + i;
        while (this.sh.data.length <= ri) this.sh.data.push([]);
        for (let j = 0; j < this.nc; j++) { const v = vals[i][j]; if (typeof v === 'string' && v[0] === '=') opsi.rumus = (opsi.rumus || 0) + 1; this.sh.data[ri][this.c - 1 + j] = typeof v === 'string' && v[0] === "'" ? v.slice(1) : v; }
      }
      return this;
    }
    clearContent() {
      for (let i = 0; i < this.nr; i++) {
        const row = this.sh.data[this.r - 1 + i];
        if (row) for (let j = 0; j < this.nc; j++) row[this.c - 1 + j] = '';
      }
      return this;
    }
    setNumberFormat() { return this; }
    setFontWeight() { return this; }
    setBackground() { return this; }
  }
  class Sheet {
    constructor(ss, name) { this.ss = ss; this.name = name; this.data = []; this.maxRows = 1000; }
    getName() { return this.name; }
    setName(n) { this.name = n; return this; }
    getRange(r, c, nr, nc) {
      if (typeof r === 'string') throw new Error('A1 tidak didukung mock');
      if (c + (nc || 1) - 1 > this.getMaxColumns()) throw new Error('The coordinates of the range are outside the dimensions of the sheet.');
      return new Range(this, r, c, nr || 1, nc || 1);
    }
    getLastRow() {
      for (let i = this.data.length - 1; i >= 0; i--) {
        if ((this.data[i] || []).some((v) => v !== '' && v !== undefined && v !== null)) return i + 1;
      }
      return 0;
    }
    getLastColumn() { let n = 0; for (const r of this.data) if (r.length > n) n = r.length; return n; }
    getMaxRows() { return this.maxRows; }
    insertRowsAfter(after, n) { this.maxRows += n; }
    insertColumnsAfter(after, n) { this.maxCols = this.getMaxColumns() + n; }
    getMaxColumns() { return this.maxCols === undefined ? 26 : this.maxCols; }
    deleteColumns(start, n) {
      if (this.getLastColumn() >= start) throw new Error('mock: kolom berisi tidak boleh dihapus');
      this.maxCols = this.getMaxColumns() - n;
    }
    deleteRows(start, n) {
      if (this.maxRows - n < 2) throw new Error('Sorry, it is not possible to delete all non-frozen rows.');
      this.data.splice(start - 1, n); this.maxRows -= n;
    }
    setFrozenRows() {}
  }
  class SS {
    constructor(name) { this.id = idBaru('ss'); this.name = name; this.sheets = [new Sheet(this, 'Sheet1')]; files[this.id] = { kind: 'ss', ss: this, name, parent: null }; }
    getId() { return this.id; }
    getUrl() { return 'https://docs.google.com/spreadsheets/d/' + this.id; }
    getSheetByName(n) { return this.sheets.find((s) => s.name === n) || null; }
    getSheets() { return this.sheets.slice(); }
    insertSheet(n) { const s = new Sheet(this, n); this.sheets.push(s); return s; }
    deleteSheet(s) { this.sheets = this.sheets.filter((x) => x !== s); }
  }
  const files = {};
  const SpreadsheetApp = {
    create: (name) => new SS(name),
    openById: (id) => { const f = files[id]; if (!f || f.kind !== 'ss' || f.trashed) throw new Error('Spreadsheet tidak ada: ' + id); return f.ss; },
    flush: () => {}
  };

  // ---------- Drive ----------
  class Folder {
    constructor(name, parent) { this.id = idBaru('fd'); this.name = name; this.parent = parent; folders[this.id] = this; }
    getId() { return this.id; }
    getName() { return this.name; }
    getUrl() { return 'https://drive.google.com/drive/folders/' + this.id; }
    getSharingAccess() { return this.akses || 'PRIVATE'; }
    getEditors() { return []; }
    getViewers() { return []; }
    isTrashed() { return !!this.trashed; }
    setTrashed(v) { this.trashed = v; }
    getFolders() { return iter(Object.values(folders).filter((f) => f.parent === this && !f.trashed)); }
    getFoldersByName(n) { const l = Object.values(folders).filter((f) => f.parent === this && f.name === n); return iter(l); }
    createFolder(n) { return new Folder(n, this); }
    getFilesByName(n) { return iter(Object.keys(files).filter((id) => files[id].parent === this && files[id].name === n && !files[id].trashed).map((id) => fileObj(id))); }
    createFile(blob) { const id = idBaru('file'); files[id] = { kind: 'file', name: blob.getName(), parent: this, bytes: blob.getBytes(), tipe: blob.getContentType(), created: new Date() }; return fileObj(id); }
    getFiles() { return iter(Object.keys(files).filter((id) => files[id].parent === this && !files[id].trashed).map((id) => fileObj(id))); }
  }
  const folders = {};
  const root = new Folder('root', null);
  function iter(l) { let i = 0; return { hasNext: () => i < l.length, next: () => l[i++] }; }
  function fileObj(id) {
    const f = files[id];
    if (!f) throw new Error('File tidak ada: ' + id);
    return {
      getId: () => id,
      getUrl: () => 'https://drive.google.com/file/d/' + id,
      getName: () => f.name,
      moveTo: (folder) => { f.parent = folder; },
      setTrashed: (v) => { f.trashed = v; },
      getDateCreated: () => f.created || new Date(0),
      makeCopy: (name, folder) => {
        const nid = idBaru('copy');
        files[nid] = Object.assign({}, f, { name, parent: folder, created: new Date(Date.now() + (++idSeq)), copyOf: id,
          });
        return fileObj(nid);
      },
      getSharingAccess: () => f.akses || 'PRIVATE', getEditors: () => [], getViewers: () => [],
      isTrashed: () => !!f.trashed,
      getBlob: () => ({ getBytes: () => f.bytes.slice(), getContentType: () => f.tipe }),
      getSize: () => (f.bytes || []).length
    };
  }
  const ruangDrive = { pakai: 2e9, batas: 15e9 }; // bisa diubah tes (gas.ruangDrive)
  const DriveApp = {
    Access: { PRIVATE: 'PRIVATE' },
    getStorageUsed: () => ruangDrive.pakai, getStorageLimit: () => ruangDrive.batas,
    getRootFolder: () => root,
    getFolderById: (id) => { if (!folders[id]) throw new Error('Folder tidak ada'); return folders[id]; },
    getFileById: (id) => fileObj(id)
  };

  // ---------- Lain-lain ----------
  const props = {};
  const PropertiesService = { getScriptProperties: () => ({ getProperty: (k) => props[k] || null, setProperty: (k, v) => { props[k] = String(v); }, deleteProperty: (k) => { delete props[k]; }, getProperties: () => Object.assign({}, props) }) };
  const cacheData = {};
  const CacheService = { getScriptCache: () => ({
    get: (k) => (k in cacheData ? cacheData[k] : null), put: (k, v) => { cacheData[k] = String(v); }, remove: (k) => { delete cacheData[k]; }
  }) };
  const LockService = { getScriptLock: () => ({ tryLock: () => true, waitLock: () => {}, releaseLock: () => {} }) };
  const triggers = [];
  const ScriptApp = {
    AuthMode: { FULL: 'FULL' }, mintaIzin: [], requireAllScopes: (mode) => { ScriptApp.mintaIzin.push(mode); },
    getProjectTriggers: () => triggers.slice(),
    deleteTrigger: (t) => { triggers.splice(triggers.indexOf(t), 1); },
    newTrigger: (fn) => {
      const b = { timeBased: () => b, onMonthDay: () => b, atHour: () => b, onWeekDay: () => b, everyDays: () => b, everyHours: () => b, everyMinutes: () => b,
        create: () => { const t = { getHandlerFunction: () => fn }; triggers.push(t); return t; } };
      return b;
    },
    WeekDay: { SUNDAY: 'SUNDAY' },
    getOAuthToken: () => 'tok'
  };

  let jamPalsu = opsi.sekarang ? new Date(opsi.sekarang) : null;
  const RealDate = Date;
  function fmt(d, pola) {
    const p = {};
    new Intl.DateTimeFormat('en-GB', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' })
      .formatToParts(d).forEach((x) => { p[x.type] = x.value; });
    return pola.replace(/'([^']*)'|yyyy|yy|MM|dd|HH|mm|ss/g, (m, lit) => {
      if (lit !== undefined) return lit;
      return { yyyy: p.year, yy: p.year.slice(2), MM: p.month, dd: p.day, HH: p.hour, mm: p.minute, ss: p.second }[m];
    });
  }
  const bertanda = (buf) => Array.from(buf).map((b) => (b > 127 ? b - 256 : b));
  const Utilities = {
    computeDigest: (alg, s) => Array.from(crypto.createHash('sha256').update(s, 'utf8').digest()).map((b) => (b > 127 ? b - 256 : b)),
    DigestAlgorithm: { SHA_256: 'sha256' },
    getUuid: () => crypto.randomUUID(),
    Charset: { UTF_8: 'utf8' }, MacAlgorithm: { HMAC_SHA_1: 'sha1' },
    computeHmacSha256Signature: (v, k) => bertanda(crypto.createHmac('sha256', k).update(v, 'utf8').digest()),
    computeHmacSignature: (alg, v, k) => {
      if (v.concat(k).some((b) => b < -128 || b > 127)) throw new Error('Byte di luar rentang');
      return bertanda(crypto.createHmac(alg, Buffer.from(k.map((b) => b & 255))).update(Buffer.from(v.map((b) => b & 255))).digest());
    },
    formatDate: (d, tz, pola) => fmt(d, pola),
    base64Decode: (t) => {
      if (typeof t !== 'string' || !/^[A-Za-z0-9+/]*={0,2}$/.test(t) || t.length % 4) throw new Error('Could not decode string.');
      return bertanda(Buffer.from(t, 'base64'));
    },
    newBlob: (bytes, tipe, nama) => ({ getBytes: () => bytes.slice(), getContentType: () => tipe, getName: () => nama }),
    base64Encode: (bytes) => Buffer.from(bytes.map((b) => b & 255)).toString('base64')
  };
  const Session = { getScriptTimeZone: () => TZ, getEffectiveUser: () => ({ getEmail: () => 'pemilik@contoh.test' }) };
  const surat = [];
  const MailApp = { sendEmail: (o) => { surat.push(o); }, getRemainingDailyQuota: () => 100 - surat.length };
  const ContentService = { createTextOutput: (s) => ({ s, setMimeType() { return this; } }), MimeType: { JSON: 'json' } };
  const MimeType = { PDF: 'application/pdf' };
  const logs = [];
  const konsol = { log: (...a) => logs.push(a.join(' ')), error: (...a) => logs.push('ERR ' + a.join(' ')) };

  // Date yang bisa dipalsukan ("sekarang")
  function FakeDate(...a) {
    if (!(this instanceof FakeDate)) return new RealDate(jamPalsu || RealDate.now()).toString();
    if (a.length === 0) return new RealDate(jamPalsu ? jamPalsu.getTime() : RealDate.now());
    return new RealDate(...a);
  }
  FakeDate.prototype = RealDate.prototype;
  FakeDate.now = () => (jamPalsu ? jamPalsu.getTime() : RealDate.now());
  FakeDate.UTC = RealDate.UTC;
  FakeDate.parse = RealDate.parse;

  return {
    global: { SpreadsheetApp, DriveApp, PropertiesService, CacheService, LockService, ScriptApp,
      Utilities, Session, ContentService, MimeType, MailApp, console: konsol, Date: FakeDate },
    files, folders, props, cacheData, triggers, logs, opsi, surat, ruangDrive,
    setSekarang: (iso) => { jamPalsu = new RealDate(iso); }
  };
}

module.exports = { buatGas };
