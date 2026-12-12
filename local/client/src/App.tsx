import { Navigate, Outlet, Route, Routes } from "react-router-dom";
import SignIn from "@/app/auth/signin/page";
import SignUp from "@/app/auth/signup/page";
import EmployeeLayout from "@/app/employee/layout";
import Finance from "@/app/employee/finance/page";
import Home from "@/app/employee/home/page";
import OpenBills from "@/app/employee/open-bills/page";
import ProductSales from "@/app/employee/products/page";
import Profile from "@/app/employee/profile/page";
import Reservation from "@/app/employee/reservation/page";
import TransactionDetails from "@/app/employee/transaction/[date]/page";
import AuthLayout from "@/app/auth/layout";

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Navigate to="/auth/signin" replace />} />
      <Route path="/auth" element={<AuthLayout><Outlet /></AuthLayout>}>
        <Route path="signin" element={<SignIn />} />
        <Route path="signup" element={<SignUp />} />
      </Route>
      <Route
        path="/employee"
        element={<EmployeeLayout><Outlet /></EmployeeLayout>}
      >
        <Route index element={<Navigate to="home" replace />} />
        <Route path="home" element={<Home />} />
        <Route path="finance" element={<Finance />} />
        <Route path="open-bills" element={<OpenBills />} />
        <Route path="products" element={<ProductSales />} />
        <Route path="profile" element={<Profile />} />
        <Route path="reservation" element={<Reservation />} />
        <Route path="transaction/:date" element={<TransactionDetails />} />
        <Route
          path="unpaid"
          element={<Navigate to="/employee/open-bills" replace />}
        />
      </Route>
      <Route path="*" element={<Navigate to="/auth/signin" replace />} />
    </Routes>
  );
}
