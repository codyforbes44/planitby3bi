import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { buildPersonalReport } from "./src/lib/personal-report";
import { writeFileSync } from "fs";

const d = (n: number) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
const data: any = {
  priorities: Array.from({ length: 6 }, (_, i) => ({ title: `Priority ${i + 1}`, note: "Some longer note text that should wrap nicely inside the cell", due_date: d(i - 2), recurrence: "weekly", done: i % 3 === 0 })),
  tasks: Array.from({ length: 14 }, (_, i) => ({ title: `Task ${i}`, area: i % 2 ? "woody-ford" : "magnolia-maids", project: "Ops", due_date: d(i - 3), recurrence: "none", done: i % 4 === 0 })),
  expenses: Array.from({ length: 12 }, (_, i) => ({ name: `Expense ${i}`, category: ["software", "housing", "utilities", "auto"][i % 4], amount: 50 + i * 37.5, due_date: d(i - 5), recurrence: "monthly", paid: i % 3 === 0, payment_account_name: "Chase", payment_account_last4: "1234", reimbursable: i % 2 === 0, reimburse_from: "Woody Ford", submitted_at: i % 4 === 0 ? new Date().toISOString() : null, reimbursed_at: i % 6 === 0 ? new Date().toISOString() : null, archived_at: i === 11 ? new Date().toISOString() : null })),
  pawn: [{ item: "Guitar", amount: 320, deadline: d(-1), status: "active" }, { item: "Watch", amount: 150, deadline: d(9), status: "redeemed" }],
  grocery: Array.from({ length: 9 }, (_, i) => ({ name: `Item ${i}`, aisle: ["produce", "dairy", "pantry"][i % 3], qty: i + 1, unit: "ea", est_price: 3.5 * (i + 1), note: "note", checked: i % 3 === 0 })),
  areas: [{ slug: "woody-ford", name: "Woody Ford" }, { slug: "magnolia-maids", name: "Magnolia Maids" }],
  vaultNotes: [{ title: "Wifi", body: "Line one of the secret\nLine two with more detail about the account and a long tail of text.", created_at: d(-30), updated_at: d(-1) }, { title: "Codes", body: "1234", created_at: d(-10), updated_at: d(-2) }],
  calls: Array.from({ length: 5 }, (_, i) => ({ contact_name: `Contact ${i}`, phone: "555-0100", purpose: "Follow up on the account balance", scheduled_at: new Date().toISOString(), follow_up_at: null, status: i % 2 ? "done" : "todo", disposition: null })),
  appointments: Array.from({ length: 4 }, (_, i) => ({ title: `Appt ${i}`, starts_at: new Date(Date.now() + i * 86400000).toISOString(), location: "Office", recurrence: i ? "weekly" : "none", recur_interval: 2, google_event_id: i % 2 ? "abc" : null, done: false, all_day: i === 3 })),
  profile: { full_name: "Cody Forbes", email: "codyforbes@gmail.com", phone: "555-0111" },
  user: { email: "codyforbes@gmail.com", id: "u1" },
};

for (const [name, opts] of [["full", { includeVaultContents: true }], ["min", { includeSummary: false, includeCharts: true, sections: { priorities: true, tasks: false, appointments: false, calls: false, expenses: false, pawn: false, grocery: false, vault: false } }]] as any) {
  const doc = new jsPDF({ unit: "pt", format: "letter", orientation: "portrait", compress: true });
  const meta = buildPersonalReport(doc, autoTable as any, data, opts);
  writeFileSync(`/tmp/qa/${name}.pdf`, Buffer.from(doc.output("arraybuffer")));
  console.log(name, meta);
}
