import BottomSheet from "./BottomSheet";
import TransactionForm from "./TransactionForm";
import { parseAmount } from "../constants/ledger";

export default function TransactionModal({
  isOpen,
  onClose,
  isEditing,
  onSubmit,
  isSubmitting,
  ...formProps
}) {
  const amountValue = parseAmount(formProps.amt);

  return (
    <BottomSheet
      isOpen={isOpen}
      onClose={onClose}
      title={isEditing ? "Edit Transaction" : "New Transaction"}
      trailingAction={
        <button
          type="button"
          className="link-btn confirm"
          onClick={onSubmit}
          disabled={amountValue <= 0 || formProps.loading || isSubmitting}
          style={{
            opacity: amountValue <= 0 || formProps.loading || isSubmitting ? 0.4 : 1,
            fontWeight: 600,
            display: "inline-flex",
            alignItems: "center",
            gap: 6,
          }}
        >
          {isSubmitting ? (
            <>
              <span className="spinner-sm" />
              {isEditing ? "Saving…" : "Adding…"}
            </>
          ) : isEditing ? (
            "Save"
          ) : (
            "Add"
          )}
        </button>
      }
    >
      <TransactionForm {...formProps} quickPresets={isEditing ? null : formProps.quickPresets} />
    </BottomSheet>
  );
}
