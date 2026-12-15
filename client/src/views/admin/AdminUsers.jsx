import { useEffect, useMemo, useState } from "react";
import { useAdminUsers, useStations } from "../../hooks/apiHooks";
import { useUserContext } from "../../hooks/contextHooks";

const ROLES = ["GUARD", "ADMIN"];
const EMPTY = { username: "", email: "", password: "", role: "GUARD", stationCode: "HKI" };
const MIN_PASSWORD = 8;

const input = "h-10 w-full rounded-lg border border-gray-300 bg-white px-3 text-sm disabled:bg-gray-100 disabled:text-gray-500";
const button = "h-10 rounded-lg px-4 text-sm font-medium disabled:opacity-50";

const roleBadge = (role) =>
    `inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${
        role === "ADMIN" ? "bg-purple-100 text-purple-800" : "bg-gray-100 text-gray-700"
    }`;

/** Form for a new user (user = null) or for editing one. */
const UserForm = ({ user, isSelf, stations, onSave, onCancel }) => {
    const [form, setForm] = useState(user ? { ...user, password: "" } : EMPTY);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState(null);
    const editing = !!user;

    const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

    const submit = async (e) => {
        e.preventDefault();
        if (!editing && form.password.length < MIN_PASSWORD) {
            setError(`Password must be at least ${MIN_PASSWORD} characters`);
            return;
        }
        if (editing && form.password && form.password.length < MIN_PASSWORD) {
            setError(`New password must be at least ${MIN_PASSWORD} characters`);
            return;
        }
        setSaving(true);
        setError(null);
        try {
            await onSave({
                username: form.username.trim(),
                email: form.email.trim(),
                password: form.password,
                role: form.role,
                stationCode: form.stationCode.trim().toUpperCase(),
            });
        } catch (err) {
            setError(err.message);
            setSaving(false);
        }
    };

    return (
        <form onSubmit={submit} className="rounded-xl border border-gray-200 bg-white p-4 sm:p-5">
            <h3 className="font-semibold">{editing ? `Edit ${user.username}` : "New user"}</h3>

            <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <label className="text-sm">
                    <span className="font-medium text-gray-700">Username</span>
                    <input
                        required
                        maxLength={50}
                        value={form.username}
                        onChange={set("username")}
                        disabled={isSelf}
                        title={isSelf ? "You can't rename yourself while logged in" : undefined}
                        className={`${input} mt-1`}
                        autoComplete="off"
                    />
                </label>
                <label className="text-sm">
                    <span className="font-medium text-gray-700">Email</span>
                    <input
                        required
                        type="email"
                        maxLength={50}
                        value={form.email}
                        onChange={set("email")}
                        className={`${input} mt-1`}
                        autoComplete="off"
                    />
                </label>
                <label className="text-sm">
                    <span className="font-medium text-gray-700">{editing ? "New password" : "Password"}</span>
                    <input
                        type="password"
                        required={!editing}
                        value={form.password}
                        onChange={set("password")}
                        placeholder={editing ? "Leave empty to keep the current one" : `At least ${MIN_PASSWORD} characters`}
                        className={`${input} mt-1`}
                        autoComplete="new-password"
                    />
                </label>
                <div className="grid grid-cols-2 gap-3">
                    <label className="text-sm">
                        <span className="font-medium text-gray-700">Role</span>
                        <select
                            value={form.role}
                            onChange={set("role")}
                            disabled={isSelf}
                            title={isSelf ? "You can't remove your own admin role" : undefined}
                            className={`${input} mt-1`}
                        >
                            {ROLES.map((r) => <option key={r} value={r}>{r}</option>)}
                        </select>
                    </label>
                    <label className="text-sm">
                        <span className="font-medium text-gray-700">Station</span>
                        <input
                            required
                            maxLength={10}
                            list="admin-station-codes"
                            value={form.stationCode}
                            onChange={set("stationCode")}
                            className={`${input} mt-1 uppercase`}
                        />
                        <datalist id="admin-station-codes">
                            {stations.map((s) => (
                                <option key={s.stationShortCode} value={s.stationShortCode}>
                                    {s.stationName}
                                </option>
                            ))}
                        </datalist>
                    </label>
                </div>
            </div>

            {error && <p className="mt-3 text-sm text-red-600">{error}</p>}

            <div className="mt-4 flex gap-2">
                <button type="submit" disabled={saving} className={`${button} bg-gray-700 text-white hover:bg-gray-800`}>
                    {saving ? "Saving…" : editing ? "Save changes" : "Create user"}
                </button>
                <button type="button" onClick={onCancel} className={`${button} border border-gray-300 bg-white text-gray-700 hover:bg-gray-50`}>
                    Cancel
                </button>
            </div>
        </form>
    );
};


const AdminUsers = () => {
    const { user: me } = useUserContext();
    const { stations } = useStations();
    const { getUsers, createUser, updateUser, deleteUser } = useAdminUsers();

    const [users, setUsers] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [query, setQuery] = useState("");
    const [editing, setEditing] = useState(null); // null = closed, "new", or a user object
    const [confirmDelete, setConfirmDelete] = useState(null); // user id waiting for confirmation

    const passengerStations = useMemo(() => stations.filter((s) => s.passengerTraffic), [stations]);

    const load = async () => {
        try {
            setUsers(await getUsers());
            setError(null);
        } catch (e) {
            setError(e.message);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        load();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const visible = useMemo(() => {
        const q = query.trim().toLowerCase();
        if (!q) return users;
        return users.filter((u) =>
            [u.username, u.email, u.role, u.stationCode].some((v) => v?.toLowerCase().includes(q))
        );
    }, [users, query]);

    const save = async (data) => {
        if (editing === "new") await createUser(data);
        else await updateUser(editing.id, data);
        setEditing(null);
        await load();
    };

    const remove = async (u) => {
        try {
            await deleteUser(u.id);
            setConfirmDelete(null);
            await load();
        } catch (e) {
            setError(e.message);
        }
    };

    const isSelf = (u) => u.username === me?.username;

    return (
        <main className="px-4 py-8 sm:px-6">
            <div className="mx-auto w-full max-w-4xl">
                <div className="flex flex-wrap items-end justify-between gap-3">
                    <div>
                        <h2 className="text-3xl font-bold tracking-tight">Users</h2>
                        <p className="mt-1 text-gray-500">
                            {loading ? "Loading…" : `${users.length} user${users.length === 1 ? "" : "s"}`}
                        </p>
                    </div>
                    {editing === null && (
                        <button onClick={() => setEditing("new")} className={`${button} bg-gray-700 text-white hover:bg-gray-800`}>
                            New user
                        </button>
                    )}
                </div>

                {error && <p className="mt-4 text-red-600">{error}</p>}

                {editing !== null && (
                    <div className="mt-6">
                        <UserForm
                            key={editing === "new" ? "new" : editing.id}
                            user={editing === "new" ? null : editing}
                            isSelf={editing !== "new" && isSelf(editing)}
                            stations={passengerStations}
                            onSave={save}
                            onCancel={() => setEditing(null)}
                        />
                    </div>
                )}

                {users.length > 0 && (
                    <input
                        type="search"
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        placeholder="Search by name, email, role or station"
                        className={`${input} mt-6`}
                    />
                )}

                {!loading && !error && users.length === 0 && (
                    <p className="mt-6 text-gray-500">No users yet.</p>
                )}
                {users.length > 0 && visible.length === 0 && (
                    <p className="mt-6 text-gray-500">No users match “{query}”.</p>
                )}

                {visible.length > 0 && (
                    <div className="mt-3 overflow-hidden rounded-xl border border-gray-200 bg-white">
                        {visible.map((u) => (
                            <div
                                key={u.id}
                                className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-gray-100 px-4 py-4 last:border-b-0 sm:px-5"
                            >
                                <div className="min-w-0 flex-1">
                                    <p className="truncate font-semibold">
                                        {u.username}
                                        {isSelf(u) && <span className="ml-2 text-xs font-normal text-gray-400">(you)</span>}
                                    </p>
                                    <p className="truncate text-sm text-gray-500">{u.email}</p>
                                </div>

                                <span className={roleBadge(u.role)}>{u.role}</span>
                                <span className="w-12 text-sm font-medium text-gray-700">{u.stationCode}</span>

                                <div className="flex gap-2">
                                    {confirmDelete === u.id ? (
                                        <>
                                            <button onClick={() => remove(u)} className={`${button} h-9 bg-red-600 text-white hover:bg-red-700`}>
                                                Delete
                                            </button>
                                            <button onClick={() => setConfirmDelete(null)} className={`${button} h-9 border border-gray-300 text-gray-700 hover:bg-gray-50`}>
                                                Keep
                                            </button>
                                        </>
                                    ) : (
                                        <>
                                            <button
                                                onClick={() => { setEditing(u); setConfirmDelete(null); }}
                                                className={`${button} h-9 border border-gray-300 text-gray-700 hover:bg-gray-50`}
                                            >
                                                Edit
                                            </button>
                                            <button
                                                onClick={() => setConfirmDelete(u.id)}
                                                disabled={isSelf(u)}
                                                title={isSelf(u) ? "You can't delete your own account" : undefined}
                                                className={`${button} h-9 border border-red-200 text-red-700 hover:bg-red-50`}
                                            >
                                                Delete
                                            </button>
                                        </>
                                    )}
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </div>
        </main>
    );
};

export default AdminUsers;
