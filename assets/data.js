'use strict';
// Settori e generatore di dati fittizi.
const SECTORS = {
  riparazioni: {
    label: 'Riparazioni', company: 'Laboratorio Demo',
    record: 'Riparazione', records: 'Riparazioni', code: 'RIP', subject: 'Dispositivo', detail: 'Problema',
    subjects: ['Smartphone', 'PC', 'Console', 'Tablet'],
    details: ['Schermo rotto', 'Batteria da sostituire', 'Non si accende', 'Pulizia e pasta termica', 'Connettore di ricarica'],
    statuses: ['In attesa', 'In lavorazione', 'Attesa ricambio', 'Pronto', 'Consegnato', 'Annullato'],
    done: 'Consegnato', cancelled: 'Annullato', costs: ['Ricambi', 'Attrezzatura', 'Affitto', 'Utenze'], price: [30, 220]
  },
  negozio: {
    label: 'Negozio e ordini', company: 'Negozio Demo',
    record: 'Ordine', records: 'Ordini', code: 'ORD', subject: 'Categoria', detail: 'Articolo',
    subjects: ['Abbigliamento', 'Casa', 'Elettronica', 'Regalistica'],
    details: ['Articolo A', 'Articolo B', 'Articolo C', 'Confezione regalo', 'Fornitura mensile'],
    statuses: ['Ricevuto', 'In preparazione', 'Spedito', 'Consegnato', 'Annullato'],
    done: 'Consegnato', cancelled: 'Annullato', costs: ['Fornitori', 'Spedizioni', 'Affitto', 'Utenze'], price: [15, 180]
  },
  studio: {
    label: 'Studio e servizi', company: 'Studio Demo',
    record: 'Pratica', records: 'Pratiche', code: 'PRA', subject: 'Servizio', detail: 'Oggetto',
    subjects: ['Consulenza', 'Progettazione', 'Assistenza', 'Formazione'],
    details: ['Primo incontro', 'Revisione documenti', 'Rinnovo annuale', 'Sopralluogo', 'Relazione tecnica'],
    statuses: ['Aperta', 'In corso', 'Attesa documenti', 'Completata', 'Annullata'],
    done: 'Completata', cancelled: 'Annullata', costs: ['Collaboratori', 'Software', 'Affitto', 'Utenze'], price: [60, 600]
  }
};

const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const daysAgo = n => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() - n); return iso(d); };

function seedData(key) {
  const s = SECTORS[key];
  let x = 7 + Object.keys(SECTORS).indexOf(key) * 101;
  const rnd = n => { x = (x * 48271) % 2147483647; return x % n; };
  const pick = a => a[rnd(a.length)];
  const clients = Array.from({ length: 18 }, (_, i) => {
    const n = String(i + 1).padStart(2, '0');
    return { id: i + 1, name: `Cliente ${n}`, phone: `000 000 00${n}`, email: `cliente${n}@example.com` };
  });
  const records = [], moves = [];
  const open = s.statuses.filter(v => v !== s.done && v !== s.cancelled);
  for (let i = 0; i < 120; i++) {
    const age = Math.floor((119 - i) * 3) + rnd(3);
    const status = age < 24 && rnd(2) ? pick(open) : (rnd(10) ? s.done : s.cancelled);
    const price = s.price[0] + rnd((s.price[1] - s.price[0]) / 5) * 5;
    const closed = status === s.done || status === s.cancelled ? daysAgo(Math.max(0, age - rnd(6))) : '';
    records.push({ id: i + 1, client: pick(clients).name, subject: pick(s.subjects), detail: pick(s.details), status, opened: daysAgo(age), closed, price });
    if (status === s.done) moves.push({ id: moves.length + 1, date: closed, type: 'Entrata', category: s.records, amount: price, note: '', record: i + 1 });
  }
  for (let m = 0; m < 12; m++) {
    s.costs.forEach((category, i) => {
      const amount = i < 2 ? Math.round((s.price[1] * (2 + rnd(4))) / 5) : [s.price[1], 70][i - 2];
      moves.push({ id: moves.length + 1, date: daysAgo(m * 30 + 3 + i * 5), type: 'Uscita', category, amount, note: '', record: 0 });
    });
  }
  return { records, moves, clients, subjects: [...s.subjects], costs: [...s.costs] };
}
