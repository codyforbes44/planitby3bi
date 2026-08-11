import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { buildPersonalReport } from "/dev-server/src/lib/personal-report";
import { writeFileSync } from "fs";

const mk = (n: number, f: (i: number) => any) => Array.from({ length: n }, (_, i) => f(i));
const data: any = {
  profile: { preferred_name: "Cody Forbes", full_name: "Cody Forbes", email: "codyforbes@gmail.com", phone: "(555) 123-4567" },
  user: { email: "codyforbes@gmail.com", id: "u1" },
  areas: [{ slug: "house", name: "House" }, { slug: "magnolia-maids", name: "Magnolia Maids" }, { slug: "woody-ford", name: "Woody Ford" }, { slug: "todo", name: "To-do" }],
  priorities: mk(9, i => ({ title: `Priority item number ${i + 1} with a fairly long descriptive title`, note: i % 2 ? "Some note about context here" : null, due_date: i % 3 ? "2026-08-20" : "2026-07-01", recurrence: i % 2 ? "weekly" : "none", done: i % 4 === 0, is_private: i === 8 })),
  tasks: mk(28, i => ({ title: `Task ${i + 1} do the thing properly`, area: ["house", "magnolia-maids", "woody-ford", "todo"][i % 4], project: i % 3 ? "Leads" : null, due_date: i % 2 ? "2026-08-15" : "2026-06-02", recurrence: "none", done: i % 5 === 0, is_private: false })),
  expenses: mk(22, i => ({ name: ["Electric", "Mobile", "Rent", "Lovable", "Anthropic"][i % 5], amount: 120.5 * (i + 1), category: ["utilities", "housing", "software"][i % 3], due_date: i % 2 ? "2026-08-05" : "2026-07-05", recurrence: "monthly", paid: i % 3 === 0, archived_at: i === 7 ? new Date().toISOString() : null, payment_account_name: "Chase Freedom", payment_account_last4: "4821", reimbursable: i % 4 === 0, reimburse_from: "Woody Ford", submitted_at: i % 8 === 0 ? new Date().toISOString() : null, reimbursed_at: i === 0 ? new Date().toISOString() : null, is_private: false })),
  pawn: mk(6, i => ({ item: `One-off item ${i + 1}`, amount: 300 + i * 40, deadline: i % 2 ? "2026-09-01" : "2026-05-01", status: i % 3 ? "active" : "closed", is_private: false })),
  grocery: mk(24, i => ({ name: `Grocery item ${i + 1}`, qty: (i % 3) + 1, unit: i % 2 ? "lb" : null, category: ["produce", "dairy", "pantry"][i % 3], aisle: null, est_price: i % 2 ? 4.25 : null, note: i % 5 ? null : "Organic only", checked: i % 4 === 0, is_private: false })),
  calls: mk(5, i => ({ contact_name: ["PHH Mortgage", "Ally Auto", "Dentist", "Insurance", "Landlord"][i], phone: "800-555-0100", purpose: "Discuss the account balance and next steps", scheduled_at: "2026-08-12T15:00:00Z", follow_up_at: i % 2 ? "2026-08-20T15:00:00Z" : null, status: i % 2 ? "pending" : "done", disposition: null, is_private: false })),
  appointments: mk(7, i => ({ title: `Appointment ${i + 1}`, starts_at: "2026-08-18T14:30:00Z", all_day: i === 2, location: i % 2 ? "123 Main St, Suite 400" : null, recurrence: i % 3 ? "none" : "weekly", recur_interval: 2, done: i === 6, google_event_id: i % 2 ? "abc" : null, is_private: false })),
  vaultNotes: mk(4, i => ({ title: `Note ${i + 1}`, created_at: "2026-01-05T00:00:00Z", updated_at: "2026-08-01T00:00:00Z" })),
};
const doc = new jsPDF({ unit: "pt", format: "letter", orientation: "portrait", compress: true });
const r = buildPersonalReport(doc as any, autoTable as any, data);
writeFileSync("/tmp/qa/out.pdf", Buffer.from(doc.output("arraybuffer")));
console.log(r);
