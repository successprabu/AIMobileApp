import type { NavigatorScreenParams } from "@react-navigation/native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";

export type RootDrawerParamList = {
  Home: NavigatorScreenParams<MainStackParamList> | undefined;
};

export type MainStackParamList = {
  Dashboard: undefined;
  ClientList: undefined;
  RegisterClient: { type?: "moitech" | "mahal" } | undefined;
  Enquiries: undefined;
  MyMahals: undefined;
  FollowUps: undefined;
  MahalExpenses: undefined;
  MahalStaff: undefined;
  MahalReviews: undefined;
  MahalVendors: undefined;
  MahalReports: undefined;
  MahalForm: { mahalId?: number } | undefined;
  MahalBookings: { tab?: string } | undefined;
  BookingForm: { bookingId?: number; mahalId?: number } | undefined;
  AddMoitechCustomer: undefined;
  FunctionMaster: undefined;
  UserMaster: undefined;
  Transaction: undefined;
  TransactionList: undefined;
  AddExpenses: undefined;
  ExpensesList: undefined;
  Others: undefined;
  OthersList: undefined;
  Handover: undefined;
  IncomeReport: undefined;
  ExpensesReport: undefined;
  OthersReport: undefined;
  RegionalReport: undefined;
  SummaryReport: undefined;
  ThemeSettings: undefined;
  Help: undefined;
  UserGuide: undefined;
  MoiGiven: undefined;
  GuestEntries: undefined;
  ThankGivers: undefined;
  MoiFamily: undefined;
  MoiReturn: undefined;
  SummaryCard: undefined;
  Community: undefined;
  Post: { postId: number };
  NewPost: undefined;
  MoiBook: undefined;
  Invitations: undefined;
  OldNotebooks: undefined;
  MoiPlans: { functionId?: number } | undefined;
  MahalPlan: undefined;
  Partner: undefined;
  ChangePassword: undefined;
  History: { action?: string } | undefined;
  // Construction (SiteFlow)
  ConProject: { projectId: number; name?: string };
  ConProjectForm: { projectId?: number } | undefined;
  ConAttendance: { projectId: number; date?: string };
  ConDailyReport: { projectId: number; date?: string };
  ConMaterials: { projectId: number };
  ConTasks: { projectId: number; kind?: "Task" | "Issue" };
  ConWorkers: undefined;
  ConStaff: undefined;
  ConReports: { projectId?: number; status?: string } | undefined;
  ConPhotos: { projectId: number; date?: string };
  ConLabour: { projectId?: number } | undefined;
  ConTimeline: { projectId: number };
  ConPeriodReport: { projectId: number };
  ConPlan: undefined;
};

export type MainStackProps<T extends keyof MainStackParamList> =
  NativeStackScreenProps<MainStackParamList, T>;
