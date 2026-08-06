import HomeRoundedIcon from "@mui/icons-material/HomeRounded";
import AccountBalanceWalletRoundedIcon from "@mui/icons-material/AccountBalanceWalletRounded";
import PieChartRoundedIcon from "@mui/icons-material/PieChartRounded";
import ReceiptLongRoundedIcon from "@mui/icons-material/ReceiptLongRounded";
import SettingsRoundedIcon from "@mui/icons-material/SettingsRounded";

export const TABS = [
  { id: "overview", label: "Overview", title: "Overview", Icon: HomeRoundedIcon },
  { id: "accounts", label: "Accounts", title: "Accounts", Icon: AccountBalanceWalletRoundedIcon },
  { id: "budgets", label: "Budgets", title: "Budgets", Icon: PieChartRoundedIcon },
  { id: "activity", label: "Activity", title: "Activity", Icon: ReceiptLongRoundedIcon },
  { id: "settings", label: "Settings", title: "Settings", Icon: SettingsRoundedIcon },
];
