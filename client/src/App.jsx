import { Route, Routes } from 'react-router';
import AppLayout from './components/AppLayout.jsx';
import GuestRoute from './components/GuestRoute.jsx';
import ProtectedRoute from './components/ProtectedRoute.jsx';
import LoginPage from './features/auth/LoginPage.jsx';
import RegisterPage from './features/auth/RegisterPage.jsx';
import ExpenseFormPage from './features/expenses/ExpenseFormPage.jsx';
import GroupPage from './features/groups/GroupPage.jsx';
import NewGroupPage from './features/groups/NewGroupPage.jsx';
import SettleUpPage from './features/settlements/SettleUpPage.jsx';
import DashboardPage from './pages/DashboardPage.jsx';
import NotFoundPage from './pages/NotFoundPage.jsx';

export default function App() {
  return (
    <Routes>
      <Route element={<GuestRoute />}>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
      </Route>
      <Route element={<ProtectedRoute />}>
        <Route element={<AppLayout />}>
          <Route path="/" element={<DashboardPage />} />
          <Route path="/groups/new" element={<NewGroupPage />} />
          <Route path="/groups/:groupId" element={<GroupPage />} />
          <Route path="/groups/:groupId/expenses/new" element={<ExpenseFormPage />} />
          <Route path="/groups/:groupId/expenses/:expenseId/edit" element={<ExpenseFormPage />} />
          <Route path="/groups/:groupId/settle" element={<SettleUpPage />} />
        </Route>
      </Route>
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}
