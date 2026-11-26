import { useState } from "react";
import { Button } from "../components/Button";
import { Feedback } from "../components/Feedback";
import { getErrorMessage, type DownloadedFile } from "../lib/api";

type ReportFormat = "csv" | "xlsx" | "pdf";

function filenameFrom(disposition: string | null, format: ReportFormat) {
  const match = /filename="?([^";]+)"?/i.exec(disposition ?? "");
  return match?.[1] ?? `postal-service-admin-report.${format}`;
}

export function AdminReportsPanel({
  download,
}: {
  download(path: string): Promise<DownloadedFile>;
}) {
  const [loading, setLoading] = useState<ReportFormat | "">("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const exportReport = async (format: ReportFormat) => {
    setLoading(format);
    setError("");
    setMessage("");
    try {
      const result = await download(`/admin/reports/export?format=${format}`);
      const filename = filenameFrom(result.contentDisposition, format);
      const url = URL.createObjectURL(result.blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = filename;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
      setMessage(`${filename} is ready.`);
    } catch (caught) {
      setError(getErrorMessage(caught));
    } finally {
      setLoading("");
    }
  };

  return (
    <section className="admin-panel" aria-labelledby="admin-reports-title">
      <div className="admin-section-heading">
        <div>
          <span className="form-eyebrow">Operational overview</span>
          <h2 id="admin-reports-title">Reports</h2>
          <p>Export a current snapshot of users, roles, office assignments, and the postal network.</p>
        </div>
      </div>

      {error && <Feedback tone="error">{error}</Feedback>}
      {message && <Feedback tone="success">{message}</Feedback>}

      <div className="report-format-grid">
        <article className="report-format-card report-format-primary">
          <span className="report-format-label">XLSX</span>
          <h3>Workbook report</h3>
          <p>Separate summary, users, and post-office sheets for sorting and further analysis.</p>
          <Button loading={loading === "xlsx"} disabled={Boolean(loading)} onClick={() => void exportReport("xlsx")}>Download XLSX</Button>
        </article>
        <article className="report-format-card">
          <span className="report-format-label">PDF</span>
          <h3>Portable report</h3>
          <p>A compact administrative overview ready to save, print, or share internally.</p>
          <Button variant="secondary" loading={loading === "pdf"} disabled={Boolean(loading)} onClick={() => void exportReport("pdf")}>Download PDF</Button>
        </article>
        <article className="report-format-card">
          <span className="report-format-label">CSV</span>
          <h3>Raw data report</h3>
          <p>UTF-8 tabular data for lightweight processing and import into other tools.</p>
          <Button variant="secondary" loading={loading === "csv"} disabled={Boolean(loading)} onClick={() => void exportReport("csv")}>Download CSV</Button>
        </article>
      </div>

      <div className="report-contents">
        <span className="form-eyebrow">Every export includes</span>
        <div className="report-content-grid">
          <article><strong>Role summary</strong><p>Counts for clients, operators, support staff, and administrators.</p></article>
          <article><strong>User directory</strong><p>Profile identity, role, verification state, and office assignment.</p></article>
          <article><strong>Post-office network</strong><p>Postal indexes, addresses, phone numbers, and operator totals.</p></article>
        </div>
      </div>
    </section>
  );
}
