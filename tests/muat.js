/* Memuat kode server (file gabungan, sama persis dengan yang dipasang) di atas Google tiruan. */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), crypto = require('crypto');
const { buatGas } = require('./mock-gas');

function muat(sekarang) {
  const gas = buatGas({ sekarang });
  const ctx = vm.createContext(Object.assign({}, gas.global));
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../apps-script-gabungan/Code.gs'), 'utf8'), ctx, { filename: 'Code.gs' });
  const kirim = (o) => JSON.parse(ctx.doPost({ postData: { contents: typeof o === 'string' ? o : JSON.stringify(o) } }).s);
  const api = (aksi, data, token, reqId) => kirim({ aksi, data, token, reqId: reqId || crypto.randomBytes(10).toString('hex') });
  const kunci = (sandi, user) => crypto.pbkdf2Sync(sandi, 'tri-putri/v1/' + user, 300000, 32, 'sha256').toString('hex');
  const totp = (b32, geser) => {
    let bit = ''; for (const c of b32) bit += 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.indexOf(c).toString(2).padStart(5, '0');
    const key = Buffer.from(bit.match(/.{8}/g).map((x) => parseInt(x, 2)));
    const m = Buffer.alloc(8); m.writeBigUInt64BE(BigInt(Math.floor(gas.global.Date.now() / 30000) + (geser || 0)));
    const h = crypto.createHmac('sha1', key).update(m).digest(), o = h[19] & 15;
    return String((h.readUInt32BE(o) & 0x7fffffff) % 1e6).padStart(6, '0');
  };
  const aktivasiLog = () => {
    const t = gas.logs.filter((l) => /AKTIVASI SUPERADMIN/.test(l)).pop();
    return { user: /Username : (\S+)/.exec(t)[1], kode: /Kode +: (\S+)/.exec(t)[1] };
  };
  return { gas, ctx, kirim, api, kunci, totp, aktivasiLog };
}
module.exports = { muat };
