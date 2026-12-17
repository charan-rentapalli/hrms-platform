const COLORS: Record<string, string> = {
  New: "pill-grey",
  Shortlisted: "pill-blue",
  Interviewing: "pill-orange",
  Offered: "pill-blue",
  Hired: "pill-green",
  Rejected: "pill-red",
  Open: "pill-green",
  Closed: "pill-grey",
  Applied: "pill-blue",
  Referral: "pill-orange",
  Pending: "pill-orange",
  Approved: "pill-green",
};

export default function StatusPill({ value }: { value: string }) {
  return <span className={`pill ${COLORS[value] ?? "pill-grey"}`}>{value}</span>;
}
