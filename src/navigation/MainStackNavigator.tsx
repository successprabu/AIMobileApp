import React from "react";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import type { MainStackParamList } from "./types";
import RoleDashboardScreen from "../screens/RoleDashboardScreen";
import HelpScreen from "../screens/HelpScreen";
import UserGuideScreen from "../screens/UserGuideScreen";
import MoiGivenScreen from "../screens/MoiGivenScreen";
import GuestEntriesScreen from "../screens/moitech/GuestEntriesScreen";
import ThankGiversScreen from "../screens/moitech/ThankGiversScreen";
import MoiFamilyScreen from "../screens/moitech/MoiFamilyScreen";
import MoiReturnScreen from "../screens/moitech/MoiReturnScreen";
import SummaryCardScreen from "../screens/moitech/SummaryCardScreen";
import CommunityScreen from "../screens/social/CommunityScreen";
import LiveScreen from "../screens/live/LiveScreen";
import LiveWatchScreen from "../screens/live/LiveWatchScreen";
import GoLiveScreen from "../screens/live/GoLiveScreen";
import PostScreen from "../screens/social/PostScreen";
import NewPostScreen from "../screens/social/NewPostScreen";
import MoiBookScreen from "../screens/moitech/MoiBookScreen";
import InvitationsScreen from "../screens/moitech/InvitationsScreen";
import OldNotebooksScreen from "../screens/moitech/OldNotebooksScreen";
import MoiPlansScreen from "../screens/moitech/MoiPlansScreen";
import MahalPlanScreen from "../screens/mahal/MahalPlanScreen";
import PartnerScreen from "../screens/moitech/PartnerScreen";
import ChangePasswordScreen from "../screens/ChangePasswordScreen";
import HistoryScreen from "../screens/HistoryScreen";
import NewReceiptScreen from "../screens/NewReceiptScreen";
import TransactionListScreen from "../screens/TransactionListScreen";
import NewExpensesScreen from "../screens/NewExpensesScreen";
import AddOthersScreen from "../screens/AddOthersScreen";
import FunctionMasterScreen from "../screens/FunctionMasterScreen";
import UserMasterScreen from "../screens/UserMasterScreen";
import TransactionReportScreen from "../screens/TransactionReportScreen";
import RegionalReportScreen from "../screens/RegionalReportScreen";
import SummaryReportScreen from "../screens/SummaryReportScreen";
import HandoverScreen from "../screens/HandoverScreen";
import ExpensesListScreen from "../screens/ExpensesListScreen";
import OthersListScreen from "../screens/OthersListScreen";
import ThemeSettingsScreen from "../screens/ThemeSettingsScreen";
import MahalBookingsScreen from "../screens/mahal/MahalBookingsScreen";
import BookingFormScreen from "../screens/mahal/BookingFormScreen";
import MyMahalsScreen from "../screens/mahal/MyMahalsScreen";
import FollowUpsScreen from "../screens/mahal/FollowUpsScreen";
import MahalFormScreen from "../screens/mahal/MahalFormScreen";
import MahalExpensesScreen from "../screens/mahal/MahalExpensesScreen";
import MahalStaffScreen from "../screens/mahal/MahalStaffScreen";
import MahalReviewsScreen from "../screens/mahal/MahalReviewsScreen";
import MahalVendorsScreen from "../screens/mahal/MahalVendorsScreen";
import MahalReportsScreen from "../screens/mahal/MahalReportsScreen";
import ClientListScreen from "../screens/admin/ClientListScreen";
import RegisterClientScreen from "../screens/admin/RegisterClientScreen";
import EnquiriesScreen from "../screens/admin/EnquiriesScreen";
import MoitechRegScreen from "../screens/admin/MoitechRegScreen";
import ConProjectScreen from "../screens/construction/ConProjectScreen";
import ConProjectFormScreen from "../screens/construction/ConProjectFormScreen";
import ConAttendanceScreen from "../screens/construction/ConAttendanceScreen";
import ConDailyReportScreen from "../screens/construction/ConDailyReportScreen";
import ConMaterialsScreen from "../screens/construction/ConMaterialsScreen";
import ConTasksScreen from "../screens/construction/ConTasksScreen";
import ConWorkersScreen from "../screens/construction/ConWorkersScreen";
import ConStaffScreen from "../screens/construction/ConStaffScreen";
import ConReportsScreen from "../screens/construction/ConReportsScreen";
import ConPhotosScreen from "../screens/construction/ConPhotosScreen";
import ConLabourScreen from "../screens/construction/ConLabourScreen";
import ConTimelineScreen from "../screens/construction/ConTimelineScreen";
import ConPeriodReportScreen from "../screens/construction/ConPeriodReportScreen";
import ConExpensesScreen from "../screens/construction/ConExpensesScreen";
import ConCostsScreen from "../screens/construction/ConCostsScreen";
import ConPartiesScreen from "../screens/construction/ConPartiesScreen";
import ConHistoryScreen from "../screens/construction/ConHistoryScreen";
import ConPlanScreen from "../screens/construction/ConPlanScreen";
import AppHeader from "./AppHeader";
import { useAppTheme } from "../hooks/useAppTheme";

const Stack = createNativeStackNavigator<MainStackParamList>();

export default function MainStackNavigator() {
  const { theme } = useAppTheme();
  const c = theme.colors;

  return (
    <Stack.Navigator
      initialRouteName="Dashboard"
      screenOptions={{
        headerShown: true,
        animation: "slide_from_right",
        animationDuration: 280,
        // Our own top bar (pages start below it; ☰ always works). Screens' setOptions title/headerRight still apply.
        header: (p) => <AppHeader {...p} />,
        contentStyle: { backgroundColor: c.background },
      }}
    >
      <Stack.Screen name="Dashboard" component={RoleDashboardScreen} />
      <Stack.Screen name="ClientList" component={ClientListScreen} />
      <Stack.Screen name="Enquiries" component={EnquiriesScreen} />
      <Stack.Screen name="RegisterClient" component={RegisterClientScreen} />
      <Stack.Screen name="MyMahals" component={MyMahalsScreen} />
      <Stack.Screen name="MahalBookings" component={MahalBookingsScreen} />
      <Stack.Screen name="FollowUps" component={FollowUpsScreen} options={{ title: "Follow-ups" }} />
      <Stack.Screen name="MahalExpenses" component={MahalExpensesScreen} />
      <Stack.Screen name="MahalStaff" component={MahalStaffScreen} />
      <Stack.Screen name="MahalReviews" component={MahalReviewsScreen} />
      <Stack.Screen name="MahalVendors" component={MahalVendorsScreen} />
      <Stack.Screen name="MahalReports" component={MahalReportsScreen} />
      {/* Forms open on top of a list, so they get a back arrow instead of the menu button. */}
      <Stack.Screen name="MahalForm" component={MahalFormScreen} />
      <Stack.Screen name="BookingForm" component={BookingFormScreen} />
      <Stack.Screen name="AddMoitechCustomer" component={MoitechRegScreen} />
      <Stack.Screen name="FunctionMaster" component={FunctionMasterScreen} />
      <Stack.Screen name="UserMaster" component={UserMasterScreen} />
      <Stack.Screen name="Transaction" component={NewReceiptScreen} />
      <Stack.Screen name="TransactionList" component={TransactionListScreen} />
      <Stack.Screen name="AddExpenses" component={NewExpensesScreen} />
      <Stack.Screen name="ExpensesList" component={ExpensesListScreen} />
      <Stack.Screen name="Others" component={AddOthersScreen} />
      <Stack.Screen name="OthersList" component={OthersListScreen} />
      <Stack.Screen name="Handover" component={HandoverScreen} />
      <Stack.Screen name="IncomeReport" component={TransactionReportScreen} />
      <Stack.Screen name="ExpensesReport" component={TransactionReportScreen} />
      <Stack.Screen name="OthersReport" component={TransactionReportScreen} />
      <Stack.Screen name="RegionalReport" component={RegionalReportScreen} />
      <Stack.Screen name="SummaryReport" component={SummaryReportScreen} />
      <Stack.Screen name="ThemeSettings" component={ThemeSettingsScreen} />
      <Stack.Screen name="Help" component={HelpScreen} />
      <Stack.Screen name="UserGuide" component={UserGuideScreen} />
      <Stack.Screen name="MoiGiven" component={MoiGivenScreen} />
      <Stack.Screen name="GuestEntries" component={GuestEntriesScreen} />
      <Stack.Screen name="ThankGivers" component={ThankGiversScreen} />
      <Stack.Screen name="MoiFamily" component={MoiFamilyScreen} />
      <Stack.Screen name="MoiReturn" component={MoiReturnScreen} />
      <Stack.Screen name="SummaryCard" component={SummaryCardScreen} />
      <Stack.Screen name="Community" component={CommunityScreen} />
      <Stack.Screen name="Live" component={LiveScreen} />
      <Stack.Screen name="LiveWatch" component={LiveWatchScreen} />
      <Stack.Screen name="GoLive" component={GoLiveScreen} />
      <Stack.Screen name="Post" component={PostScreen} />
      <Stack.Screen name="NewPost" component={NewPostScreen} />
      <Stack.Screen name="MoiBook" component={MoiBookScreen} />
      <Stack.Screen name="Invitations" component={InvitationsScreen} />
      <Stack.Screen name="OldNotebooks" component={OldNotebooksScreen} />
      <Stack.Screen name="MoiPlans" component={MoiPlansScreen} />
      <Stack.Screen name="MahalPlan" component={MahalPlanScreen} />
      <Stack.Screen name="Partner" component={PartnerScreen} />
      <Stack.Screen name="ChangePassword" component={ChangePasswordScreen} />
      <Stack.Screen name="History" component={HistoryScreen} />
      {/* Construction (SiteFlow) */}
      <Stack.Screen name="ConProject" component={ConProjectScreen} />
      <Stack.Screen name="ConProjectForm" component={ConProjectFormScreen} />
      <Stack.Screen name="ConAttendance" component={ConAttendanceScreen} />
      <Stack.Screen name="ConDailyReport" component={ConDailyReportScreen} />
      <Stack.Screen name="ConMaterials" component={ConMaterialsScreen} />
      <Stack.Screen name="ConTasks" component={ConTasksScreen} />
      <Stack.Screen name="ConWorkers" component={ConWorkersScreen} />
      <Stack.Screen name="ConStaff" component={ConStaffScreen} />
      <Stack.Screen name="ConReports" component={ConReportsScreen} />
      <Stack.Screen name="ConPhotos" component={ConPhotosScreen} />
      <Stack.Screen name="ConLabour" component={ConLabourScreen} />
      <Stack.Screen name="ConTimeline" component={ConTimelineScreen} />
      <Stack.Screen name="ConPeriodReport" component={ConPeriodReportScreen} />
      <Stack.Screen name="ConPlan" component={ConPlanScreen} />
      <Stack.Screen name="ConExpenses" component={ConExpensesScreen} />
      <Stack.Screen name="ConCosts" component={ConCostsScreen} />
      <Stack.Screen name="ConParties" component={ConPartiesScreen} />
      <Stack.Screen name="ConHistory" component={ConHistoryScreen} />
    </Stack.Navigator>
  );
}
