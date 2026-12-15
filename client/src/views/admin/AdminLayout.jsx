import { NavLink, Outlet } from "react-router";

const TABS = [
    { to: "/admin/users", label: "Users" },
    { to: "/admin/shifts", label: "Shifts" },
];

/** Shell for every admin page: a tab bar on top, the page below. */
const AdminLayout = () => {
    const tab = ({ isActive }) =>
        `-mb-px border-b-2 px-1 pb-3 text-sm font-medium ${
            isActive
                ? "border-gray-800 text-gray-900"
                : "border-transparent text-gray-500 hover:text-gray-800"
        }`;

    return (
        <div className="min-h-screen bg-gray-50">
            <div className="border-b border-gray-200 bg-white">
                <div className="mx-auto max-w-4xl px-4 pt-6 sm:px-6">
                    <p className="text-xs font-semibold uppercase tracking-wider text-gray-400">Admin</p>
                    <nav className="mt-3 flex gap-6">
                        {TABS.map((t) => (
                            <NavLink key={t.to} to={t.to} className={tab}>
                                {t.label}
                            </NavLink>
                        ))}
                    </nav>
                </div>
            </div>
            <Outlet />
        </div>
    );
};

export default AdminLayout;
