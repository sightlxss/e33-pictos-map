// разбор сейва Expedition 33 (.sav) прямо в браузере: инвентарь, уровни оружия и пиктосов, надетое
(function () {
  function parseE33Save(buf) {
    const b = new Uint8Array(buf);
    const dv = new DataView(buf);
    let s = "";
    for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode.apply(null, b.subarray(i, i + 8192));

    // FString: int32 длина с нулем на конце, затем ASCII
    function fstr(i) {
      if (i + 4 > b.length) return null;
      const n = dv.getInt32(i, true);
      if (n < 2 || n > 200 || i + 4 + n > b.length || b[i + 3 + n] !== 0) return null;
      const t = s.substr(i + 4, n - 1);
      return /^[\x20-\x7e]+$/.test(t) ? { t, end: i + 4 + n } : null;
    }

    // InventoryItems: словарь имя предмета -> количество
    const items = {};
    const inv = s.indexOf("InventoryItems\0");
    if (inv < 0) throw new Error("в файле нет инвентаря, это не сейв Expedition 33");
    for (let o = inv + 15; o < inv + 400; o++) {
      const cnt = dv.getInt32(o, true);
      if (cnt < 10 || cnt > 10000) continue;
      const got = {};
      let i = o + 4, ok = true;
      for (let k = 0; k < cnt; k++) {
        const f = fstr(i);
        if (!f || f.t.endsWith("Property")) { ok = false; break; }
        got[f.t] = dv.getInt32(f.end, true);
        i = f.end + 4;
      }
      if (ok) { Object.assign(items, got); break; }
    }
    if (!Object.keys(items).length) throw new Error("не получилось прочитать инвентарь");

    // уровни: имя стоит прямо перед свойством CurrentLevel, значение - перед None
    const levels = {};
    const wp = s.indexOf("WeaponProgressions");
    for (let q = s.indexOf("CurrentLevel_", wp); wp >= 0 && q >= 0; q = s.indexOf("CurrentLevel_", q + 13)) {
      let j = q - 6;
      while (j > 0 && b[j] >= 0x20 && b[j] < 0x7f) j--;
      const name = s.slice(j + 1, q - 5);
      if (!name || dv.getInt32(j - 3, true) !== name.length + 1) continue;
      const none = s.indexOf("\x05\0\0\0None\0", q);
      if (none < 0) break;
      levels[name] = dv.getInt32(none - 4, true);
    }

    // надетое: у каждого персонажа свой блок с EquippedItemsPerSlot
    const equip = {};
    const marks = [];
    for (let p = s.indexOf("CharacterHardcodedName_"); p >= 0; p = s.indexOf("CharacterHardcodedName_", p + 1)) marks.push(p);
    marks.forEach((p, k) => {
      const next = Math.min(k + 1 < marks.length ? marks[k + 1] : s.length, inv > p ? inv : s.length);
      const eq = s.indexOf("EquippedItemsPerSlot", p);
      if (eq < 0 || eq > next) return;
      const who = s.slice(p, p + 200).match(/NameProperty\0[\s\S]*?[\x02-\x20]\0\0\0([A-Za-z]+)\0/);
      if (!who) return;
      // в блоке персонажа подряд: надетые люмины, слоты (оружие и 3 пиктоса), очки характеристик
      const lum = s.indexOf("EquippedPassiveEffects", p);
      const attr = s.indexOf("AssignedAttributePoints", eq);
      const names = (from, to) => {
        const out = new Set();
        const re = /[\x02-\x60]\0\0\0([A-Za-z0-9_+\-]+)\0/g;
        re.lastIndex = from;
        let m;
        while ((m = re.exec(s)) && m.index < to) out.add(m[1]);
        return [...out];
      };
      equip[who[1]] = {
        slots: names(eq, attr > eq && attr < next ? attr : next),
        passives: lum >= 0 && lum < eq ? names(lum, eq) : [],
      };
    });
    return { items, levels, equip };
  }
  if (typeof module !== "undefined") module.exports = parseE33Save;
  else window.parseE33Save = parseE33Save;
})();
