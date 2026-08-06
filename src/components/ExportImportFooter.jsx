import FileDownloadRoundedIcon from "@mui/icons-material/FileDownloadRounded";
import FileUploadRoundedIcon from "@mui/icons-material/FileUploadRounded";
import DeleteForeverRoundedIcon from "@mui/icons-material/DeleteForeverRounded";
import TableChartRoundedIcon from "@mui/icons-material/TableChartRounded";
import LogoutRoundedIcon from "@mui/icons-material/LogoutRounded";
import StorageRoundedIcon from "@mui/icons-material/StorageRounded";
import PersonRoundedIcon from "@mui/icons-material/PersonRounded";
import CustomSelect from "./CustomSelect";
import AlertDialog from "./AlertDialog";

export default function ExportImportFooter({
  currency,
  handleCurrencyChange,
  currencyOptions,
  handleExportCSV,
  handleExportJSON,
  fileInputRef,
  handleImport,
  confirmClear,
  setConfirmClear,
  handleResetAll,
  dbProviderName,
  userPhone,
  onLogout,
}) {
  return (
    <>
      <section className="ios-section">
        <div className="ios-section-head">
          <span className="ios-section-title">Account</span>
        </div>
        <div className="ios-list">
          <div className="ios-row inset-sep">
            <div className="ios-row-icon" style={{ background: "#8E8E93" }}>
              <PersonRoundedIcon style={{ fontSize: 18 }} />
            </div>
            <div className="ios-row-body">
              <div className="ios-row-title">Signed in</div>
              <div className="ios-row-sub num">{userPhone}</div>
            </div>
          </div>
          <div className="ios-row inset-sep">
            <div className="ios-row-icon" style={{ background: "#5AC8FA" }}>
              <StorageRoundedIcon style={{ fontSize: 18 }} />
            </div>
            <div className="ios-row-body">
              <div className="ios-row-title">Storage</div>
              <div className="ios-row-sub">{dbProviderName}</div>
            </div>
          </div>
        </div>
      </section>

      <section className="ios-section">
        <div className="ios-section-head">
          <span className="ios-section-title">Preferences</span>
        </div>
        <div className="ios-list">
          <div className="field-row">
            <span className="field-label">Currency</span>
            <div className="field-control">
              <CustomSelect
                bare
                value={currency}
                onChange={handleCurrencyChange}
                options={currencyOptions}
                ariaLabel="Currency"
              />
            </div>
          </div>
        </div>
      </section>

      <section className="ios-section">
        <div className="ios-section-head">
          <span className="ios-section-title">Data</span>
        </div>
        <div className="ios-list">
          <button className="ios-row inset-sep" onClick={handleExportCSV}>
            <div className="ios-row-icon" style={{ background: "#34C759" }}>
              <TableChartRoundedIcon style={{ fontSize: 18 }} />
            </div>
            <div className="ios-row-body">
              <div className="ios-row-title">Export this month as CSV</div>
            </div>
          </button>
          <button className="ios-row inset-sep" onClick={handleExportJSON}>
            <div className="ios-row-icon" style={{ background: "#007AFF" }}>
              <FileDownloadRoundedIcon style={{ fontSize: 18 }} />
            </div>
            <div className="ios-row-body">
              <div className="ios-row-title">Back up everything</div>
            </div>
          </button>
          <button
            className="ios-row inset-sep"
            onClick={() => fileInputRef.current && fileInputRef.current.click()}
          >
            <div className="ios-row-icon" style={{ background: "#FF9500" }}>
              <FileUploadRoundedIcon style={{ fontSize: 18 }} />
            </div>
            <div className="ios-row-body">
              <div className="ios-row-title">Restore from backup</div>
            </div>
          </button>
          <input
            type="file"
            ref={fileInputRef}
            style={{ display: "none" }}
            accept=".json"
            onChange={handleImport}
          />
        </div>
        <p className="ios-section-foot">
          Backups include every account, budget, bill and transaction.
        </p>
      </section>

      <section className="ios-section">
        <div className="ios-list">
          <button className="ios-row inset-sep" onClick={onLogout}>
            <div className="ios-row-icon" style={{ background: "#8E8E93" }}>
              <LogoutRoundedIcon style={{ fontSize: 18 }} />
            </div>
            <div className="ios-row-body">
              <div className="ios-row-title" style={{ color: "var(--label)" }}>
                Sign out
              </div>
            </div>
          </button>
          <button className="ios-row inset-sep" onClick={() => setConfirmClear(true)}>
            <div className="ios-row-icon" style={{ background: "var(--red-solid)" }}>
              <DeleteForeverRoundedIcon style={{ fontSize: 18 }} />
            </div>
            <div className="ios-row-body">
              <div className="ios-row-title" style={{ color: "var(--red)" }}>
                Erase all data
              </div>
            </div>
          </button>
        </div>
      </section>

      <AlertDialog
        isOpen={confirmClear}
        title="Erase all data?"
        message="Every account, budget, bill and transaction will be permanently deleted. This cannot be undone."
        confirmLabel="Erase"
        destructive
        onCancel={() => setConfirmClear(false)}
        onConfirm={handleResetAll}
      />
    </>
  );
}
