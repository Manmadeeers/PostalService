import { useState } from "react";
import { Button } from "../components/Button";
import { Feedback } from "../components/Feedback";
import { getErrorMessage, type DownloadedFile } from "../lib/api";
import { useI18n } from "../i18n/I18nContext";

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
  const { t } = useI18n();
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
      setMessage(t("{filename} is ready.", { filename }));
    } catch (caught) {
      setError(t(getErrorMessage(caught)));
    } finally {
      setLoading("");
    }
  };

  return (
    <section className="admin-panel" aria-labelledby="admin-reports-title">
      <div className="admin-section-heading">
        <div>
          <span className="form-eyebrow">{t("Report exports")}</span>
          <h2 id="admin-reports-title">{t("Reports")}</h2>
          <p>{t("Export a current snapshot of users, roles, office assignments, and the postal network.")}</p>
        </div>
      </div>

      {error && <Feedback tone="error">{error}</Feedback>}
      {message && <Feedback tone="success">{message}</Feedback>}

      <div className="report-format-grid">
        <article className="report-format-card report-format-primary">
          <span className="report-format-label">XLSX</span>
          <h3>{t("Workbook report")}</h3>
          <p>{t("Separate summary, users, and post-office sheets for sorting and further analysis.")}</p>
          <Button loading={loading === "xlsx"} disabled={Boolean(loading)} onClick={() => void exportReport("xlsx")}>{t("Download XLSX")}</Button>
        </article>
        <article className="report-format-card">
          <span className="report-format-label">PDF</span>
          <h3>{t("Portable report")}</h3>
          <p>{t("A compact report for saving or printing.")}</p>
          <Button variant="secondary" loading={loading === "pdf"} disabled={Boolean(loading)} onClick={() => void exportReport("pdf")}>{t("Download PDF")}</Button>
        </article>
        <article className="report-format-card">
          <span className="report-format-label">CSV</span>
          <h3>{t("Raw data report")}</h3>
          <p>{t("UTF-8 tabular data for lightweight processing and import into other tools.")}</p>
          <Button variant="secondary" loading={loading === "csv"} disabled={Boolean(loading)} onClick={() => void exportReport("csv")}>{t("Download CSV")}</Button>
        </article>
      </div>

      <div className="report-contents">
        <span className="form-eyebrow">{t("Every export includes")}</span>
        <div className="report-content-grid">
          <article><strong>{t("Role summary")}</strong><p>{t("Counts for clients, operators, support staff, and administrators.")}</p></article>
          <article><strong>{t("User directory")}</strong><p>{t("Profile identity, role, verification state, and office assignment.")}</p></article>
          <article><strong>{t("Post-office network")}</strong><p>{t("Postal indexes, addresses, phone numbers, and operator totals.")}</p></article>
        </div>
      </div>
    </section>
  );
}
