"use client";

import { useEffect, useState } from "react";

function formatKey(t: string) {
  return t.replace(/[^a-zA-Z0-9]/g, "").toUpperCase();
}

function getStatus(stkDate: string, insDate: string, vigDate: string) {
  let expired: string[] = [];
  let warning: string[] = [];

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const check = (d: string, name: string) => {
    if (!d) return; 
    
    const target = new Date(d);
    target.setHours(0, 0, 0, 0);
    const diffDays = Math.ceil((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
    
    if (diffDays < 0) {
      expired.push(name);
    } else if (diffDays <= 30) {
      warning.push(name);
    }
  };

  check(stkDate, "STK");
  check(insDate, "pojištění");
  check(vigDate, "dálničku");

  const expiredText = expired.length > 0 ? `Propadlé: ${expired.join(", ")}` : "";
  const warningText = warning.length > 0 ? `Končí: ${warning.join(", ")}` : "";

  if (expired.length > 0) return { type: "expired", classes: "border-l-4 border-l-red-500", expiredText, warningText };
  if (warning.length > 0) return { type: "warning", classes: "border-l-4 border-l-orange-500", expiredText, warningText };
  return { type: "ok", classes: "border-l-4 border-l-emerald-500", expiredText: "", warningText: "" };
}

export default function Page() {
  const [data, setData] = useState<any>({});
  
  const [form, setForm] = useState({
    spz: "",
    brand: "",
    stkDate: "",
    insuranceDate: "",
    vignetteDate: ""
  });
  
  const [filter, setFilter] = useState<"all" | "warning" | "expired">("all");
  
  const [searchQuery, setSearchQuery] = useState("");
  const [sortBy, setSortBy] = useState<"newest" | "expiring">("newest");
  
  const [isAdmin, setIsAdmin] = useState(false);
  const [adminPass, setAdminPass] = useState("");

  async function load() {
    const res = await fetch("/api/cars");
    const json = await res.json();
    setData(json || {});
  }

  useEffect(() => { load(); }, []);

  async function login() {
    const pass = prompt("Zadejte administrátorské heslo:");
    if (!pass) return;

    const res = await fetch("/api/auth", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password: pass })
    });

    if (res.ok) {
      setIsAdmin(true);
      setAdminPass(pass);
    } else {
      alert("Nesprávné heslo!");
    }
  }

  function logout() {
    setIsAdmin(false);
    setAdminPass("");
    setForm({ spz: "", brand: "", stkDate: "", insuranceDate: "", vignetteDate: "" });
  }

  async function create() {
    if (!form.spz) {
      alert("SPZ je povinná!");
      return;
    }
    await fetch("/api/cars", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-admin-pass": adminPass
      },
      body: JSON.stringify({
        key: formatKey(form.spz),
        data: { ...form, createdAt: Date.now() } 
      })
    });
    load();
    setForm({ spz: "", brand: "", stkDate: "", insuranceDate: "", vignetteDate: "" });
  }

  async function update() {
    const existingCar = data[formatKey(form.spz)];
    const carDataToSave = { 
      ...form, 
      createdAt: existingCar?.createdAt || Date.now() 
    };

    await fetch("/api/cars/" + formatKey(form.spz), {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        "x-admin-pass": adminPass
      },
      body: JSON.stringify(carDataToSave)
    });
    load();
  }

  async function remove() {
    await fetch("/api/cars/" + formatKey(form.spz), {
      method: "DELETE",
      headers: {
        "x-admin-pass": adminPass
      }
    });
    load();
    setForm({ spz: "", brand: "", stkDate: "", insuranceDate: "", vignetteDate: "" });
  }

  let carsArray = Object.entries(data).map(([k, car]: any) => {
    return { k, car, status: getStatus(car.stkDate, car.insuranceDate, car.vignetteDate) };
  });

  carsArray.sort((a, b) => {
    if (sortBy === "newest") {
      return (b.car.createdAt || 0) - (a.car.createdAt || 0);
    } else {
      const getEarliestDate = (car: any) => {
        const dates = [car.stkDate, car.insuranceDate, car.vignetteDate]
          .filter(d => d) 
          .map(d => new Date(d).getTime());
        
        if (dates.length === 0) return Infinity;
        return Math.min(...dates);
      };

      return getEarliestDate(a.car) - getEarliestDate(b.car);
    }
  });

  const expiredCount = carsArray.filter(c => c.status.type === "expired").length;
  const warningCount = carsArray.filter(c => c.status.type === "warning").length;

  const filteredCars = carsArray.filter(c => {
    if (filter !== "all" && c.status.type !== filter) return false;
    
    if (searchQuery) {
      const query = searchQuery.toLowerCase();
      const spzMatch = (c.car.spz || "").toLowerCase().includes(query);
      const brandMatch = (c.car.brand || "").toLowerCase().includes(query);
      
      if (!spzMatch && !brandMatch) return false;
    }
    
    return true;
  });

  function exportToCSV() {
    if (filteredCars.length === 0) {
      alert("Není co exportovat.");
      return;
    }

    const exportData = filteredCars.map(({ car, status }) => {
      const formatCSDate = (d: string) => d ? new Date(d).toLocaleDateString('cs-CZ') : "";
      return {
        "SPZ": car.spz || "",
        "Značka a model": car.brand || "",
        "Platnost STK": formatCSDate(car.stkDate),
        "Platnost Pojištění": formatCSDate(car.insuranceDate),
        "Platnost Dálniční známky": formatCSDate(car.vignetteDate),
        "Varování": `${status.expiredText} ${status.warningText}`.trim() || "OK"
      };
    });

    const keys = Object.keys(exportData[0]);
    
    const csv = [keys.join(",")].concat(
      exportData.map(row => keys.map(k => `"${(row[k as keyof typeof row] || "").toString()}"`).join(","))
    ).join("\n");

    const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = "vozovy_park_export.csv";
    link.click();
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-800 via-slate-900 to-black text-white pb-10">
      
      {/* Upravená hlavička s tlačítkem pro export */}
      <header className="flex justify-between items-center p-4 bg-black/30 shadow-md mb-6">
        <div className="font-bold text-slate-300 tracking-wider">TWA</div>
        <div className="flex items-center gap-3">
          
          {/* Tlačítko pro export přesunuté sem nahoru */}
          <button 
            onClick={exportToCSV}
            className="bg-emerald-500/20 border border-emerald-500/30 text-emerald-400 hover:bg-emerald-600 hover:border-emerald-600 hover:text-white px-4 py-2 rounded transition flex items-center gap-2 text-sm font-medium active:scale-95"
          >
            📥 Export CSV
          </button>

          {isAdmin ? (
             <button onClick={logout} className="text-sm bg-slate-700 border border-slate-600 hover:bg-slate-600 px-4 py-2 rounded transition">
               Odhlásit Admina
             </button>
          ) : (
             <button onClick={login} className="text-sm bg-slate-700 border border-slate-600 hover:bg-slate-600 px-4 py-2 rounded transition">
               Admin Přihlášení
             </button>
          )}
        </div>
      </header>

      <main className="px-4 max-w-4xl mx-auto">
        <h1 className="text-3xl font-extrabold mb-8 text-center text-white">Správa vozového parku</h1>

        <div className="flex flex-col md:flex-row gap-6 mb-8 items-stretch">
          
          {isAdmin ? (
            <div className="bg-slate-800 p-6 rounded-lg shadow-xl border border-slate-700 text-white flex-grow transition-all">
              <h2 className="font-semibold mb-5 text-xl text-white">Údaje o vozidle</h2>
              <input placeholder="SPZ (např. 1A2 3456)" value={form.spz} onChange={e => setForm({...form, spz: e.target.value})} className="bg-slate-900 border border-slate-700 p-2 w-full mb-3 rounded text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500"/>
              <input placeholder="Značka a model (např. Škoda Octavia)" value={form.brand} onChange={e => setForm({...form, brand: e.target.value})} className="bg-slate-900 border border-slate-700 p-2 w-full mb-4 rounded text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500"/>
              
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-5">
                <div>
                  <label className="block text-sm text-slate-300 mb-1">STK do:</label>
                  <input type="date" value={form.stkDate} onChange={e => setForm({...form, stkDate: e.target.value})} className="bg-slate-900 border border-slate-700 p-2 w-full rounded text-white focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm sm:text-base [color-scheme:dark]"/>
                </div>
                <div>
                  <label className="block text-sm text-slate-300 mb-1">Pojištění do:</label>
                  <input type="date" value={form.insuranceDate} onChange={e => setForm({...form, insuranceDate: e.target.value})} className="bg-slate-900 border border-slate-700 p-2 w-full rounded text-white focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm sm:text-base [color-scheme:dark]"/>
                </div>
                <div>
                  <label className="block text-sm text-slate-300 mb-1">Dálnička do:</label>
                  <input type="date" value={form.vignetteDate} onChange={e => setForm({...form, vignetteDate: e.target.value})} className="bg-slate-900 border border-slate-700 p-2 w-full rounded text-white focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm sm:text-base [color-scheme:dark]"/>
                </div>
              </div>

              <div className="flex gap-3 mt-4">
                <button onClick={create} className="flex-1 rounded bg-blue-500/20 border border-blue-500/30 px-4 py-2.5 text-blue-400 hover:bg-blue-600 hover:border-blue-600 hover:text-white font-medium active:scale-95 transition-all duration-200">
                  Přidat auto
                </button>
                <button onClick={update} className="flex-1 rounded bg-amber-500/20 border border-amber-500/30 px-4 py-2.5 text-amber-400 hover:bg-amber-500 hover:border-amber-500 hover:text-black font-medium active:scale-95 transition-all duration-200">
                  Upravit
                </button>
                <button onClick={remove} className="flex-1 rounded bg-red-500/20 border border-red-500/30 px-4 py-2.5 text-red-400 hover:bg-red-600 hover:border-red-600 hover:text-white font-medium active:scale-95 transition-all duration-200">
                  Smazat
                </button>
              </div>
            </div>
          ) : (
            <div className="bg-slate-800/50 p-6 rounded-lg border border-slate-700/50 text-slate-400 flex-grow flex items-center justify-center italic">
              Pro přidání nebo úpravu vozidel se musíte přihlásit jako administrátor.
            </div>
          )}

          <div className="flex flex-row md:flex-col gap-4 w-full md:w-40 flex-shrink-0">
            <button 
              onClick={() => setFilter(filter === "warning" ? "all" : "warning")}
              className={`flex-1 flex flex-col items-center justify-center p-4 rounded-lg border transition-all duration-200 ${filter === "warning" ? "bg-orange-900/40 border-orange-500 scale-105 shadow-orange-900/30 shadow-lg" : "bg-slate-800 border-slate-700 hover:border-orange-500 hover:bg-slate-700"}`}
            >
              <div className="bg-orange-500 text-white rounded-full w-10 h-10 flex items-center justify-center text-2xl font-bold mb-2 shadow-lg">!</div>
              <span className="text-3xl font-bold text-white">{warningCount}</span>
              <span className="text-xs text-slate-400 mt-1 uppercase tracking-wider text-center">Končí brzy</span>
            </button>

            <button 
              onClick={() => setFilter(filter === "expired" ? "all" : "expired")}
              className={`flex-1 flex flex-col items-center justify-center p-4 rounded-lg border transition-all duration-200 ${filter === "expired" ? "bg-red-900/40 border-red-500 scale-105 shadow-red-900/30 shadow-lg" : "bg-slate-800 border-slate-700 hover:border-red-500 hover:bg-slate-700"}`}
            >
              <div className="bg-red-600 text-white rounded-full w-10 h-10 flex items-center justify-center text-2xl font-bold mb-2 shadow-lg">!</div>
              <span className="text-3xl font-bold text-white">{expiredCount}</span>
              <span className="text-xs text-slate-400 mt-1 uppercase tracking-wider text-center">Propadlé</span>
            </button>
          </div>
        </div>

        {/* Vyčištěný panel pro vyhledávání a řazení */}
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-6 gap-4 bg-slate-800/50 p-4 rounded-lg border border-slate-700">
          <h2 className="text-2xl font-bold text-white whitespace-nowrap">Seznam vozidel</h2>
          
          <div className="flex flex-col sm:flex-row gap-3 w-full md:w-auto items-center">
            
            <input 
              type="text" 
              placeholder="Hledat SPZ nebo značku..." 
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="bg-slate-900 border border-slate-700 p-2 rounded text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500 w-full sm:w-64 text-sm"
            />

            <select 
              value={sortBy} 
              onChange={(e) => setSortBy(e.target.value as "newest" | "expiring")}
              className="bg-slate-900 border border-slate-700 p-2 rounded text-white focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm w-full sm:w-auto cursor-pointer"
            >
              <option value="newest">Od nejnověji přidaných</option>
              <option value="expiring">Podle blížícího se data</option>
            </select>

            {filter !== "all" && (
              <button onClick={() => setFilter("all")} className="text-sm text-slate-400 hover:text-white underline transition whitespace-nowrap ml-2">
                Zrušit filtr
              </button>
            )}
          </div>
        </div>

        <ul className="space-y-4">
          {filteredCars.map(({ k, car, status }) => (
            <li 
              key={k} 
              onClick={() => isAdmin && setForm(car)} 
              className={`bg-slate-800 border border-slate-700 p-5 rounded-lg shadow-lg transition flex items-center justify-between gap-4 ${status.classes} ${isAdmin ? "cursor-pointer hover:bg-slate-700" : ""}`}
            >
              <div className="flex-grow">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 mb-1">
                  <span className="font-bold text-xl text-white">{car.spz}</span>
                  <span className="font-bold text-xl sm:col-span-2 truncate text-slate-300">{car.brand}</span>
                </div>
                
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-sm text-slate-400">
                  <p><strong className="text-slate-200">STK:</strong> {car.stkDate ? new Date(car.stkDate).toLocaleDateString('cs-CZ') : 'Nezadáno'}</p>
                  <p><strong className="text-slate-200">Pojištění:</strong> {car.insuranceDate ? new Date(car.insuranceDate).toLocaleDateString('cs-CZ') : 'Nezadáno'}</p>
                  <p><strong className="text-slate-200">Dálnička:</strong> {car.vignetteDate ? new Date(car.vignetteDate).toLocaleDateString('cs-CZ') : 'Nezadáno'}</p>
                </div>
              </div>

              <div className="flex flex-col justify-center items-center flex-shrink-0 w-32 sm:w-48 md:w-60 gap-1">
                {status.expiredText && (
                  <span className="font-bold text-sm text-red-400 text-center">
                    {status.expiredText}
                  </span>
                )}
                {status.warningText && (
                  <span className="font-bold text-sm text-orange-400 text-center">
                    {status.warningText}
                  </span>
                )}
              </div>
            </li>
          ))}
          {filteredCars.length === 0 && (
            <p className="text-slate-400 italic text-center mt-6 p-8 bg-slate-800/30 rounded-lg border border-slate-700/50">
              {searchQuery ? "Nenalezeno žádné vozidlo odpovídající hledání." : filter === "all" ? "V databázi nejsou zatím žádná auta." : "Zvolenému filtru neodpovídá žádné auto."}
            </p>
          )}
        </ul>
      </main>
    </div>
  );
}