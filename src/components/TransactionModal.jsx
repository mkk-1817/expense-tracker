import BottomSheet from "./BottomSheet";
import TransactionForm from "./TransactionForm";

export default function TransactionModal({
  isOpen,
  onClose,
  isEditing,
  onSubmit,
  ...formProps
}) {
  const amountValue = parseFloat(String(formProps.amt).replace(/[^0-9.]/g, "")) || 0;

  return (
    <BottomSheet
      isOpen={isOpen}
      onClose={onClose}
      title={isEditing ? "Edit Transaction" : "New Transaction"}
      trailingAction={
        <button
          className="link-btn confirm"
          onClick={onSubmit}
          disabled={amountValue <= 0 || formProps.loading}
          style={{
            opacity: amountValue <= 0 || formProps.loading ? 0.35 : 1,
            fontWeight: 600,
          }}
        >
          {isEditing ? "Save" : "Add"}
        </button>
      }
    >
      <TransactionForm {...formProps} quickPresets={isEditing ? null : formProps.quickPresets} />
    </BottomSheet>
  );
}
