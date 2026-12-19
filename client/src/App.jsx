import './App.css';
import {BrowserRouter, Routes, Route, Navigate} from 'react-router';

import Home from './views/Home';
import Station from './views/Station';
import TrainMap from './views/TrainMap';
import Train from './views/Train';
import Login from './views/authentication/Login';
import { UserProvider } from './contexts/UserContext';
import MandatoryCheckTrains from './views/mandatory/MandatoryCheckTrains';
import ShiftHandler from './views/controlroom/ShiftHandler';
import Layout from './components/Layout';
import ProtectedRoute from './components/ProtectedRoute';
import ProtectedAdminRoute from './components/ProtectedAdminRoute';
import AdminLayout from './views/admin/AdminLayout';
import AdminUsers from './views/admin/AdminUsers';

const App = () => {
  return (
    <BrowserRouter basename={import.meta.env.BASE_URL}>
        <UserProvider>
          <Routes>
            <Route element={<Layout />}>
              <Route path="/" element={<Home />} />
              <Route path="/station/:stationName" element={<Station />} />
              <Route path="/map" element={<TrainMap />} />
              <Route path="/train/:date/:number" element={<Train />} />
              <Route path="/login" element={<Login />} />
              {/*<Route path="/mctrains" element={<MandatoryCheckTrains />} />*/}
              {/*<Route path="/ccshift" element={<ShiftHandler />} />*/}


              {/* Login required routes below! */}
              <Route
                path="/mctrains"
                element={
                  <ProtectedRoute>
                    {' '}
                    <MandatoryCheckTrains />{' '}
                  </ProtectedRoute>
                }
              />

              {/* Admin required routes below! */}
              <Route path="/admin" element={<ProtectedAdminRoute><AdminLayout /></ProtectedAdminRoute>}>
                <Route index element={<Navigate to="users" replace />} />
                <Route path="users" element={<AdminUsers />} />
                <Route path="shifts" element={<ShiftHandler />} />
              </Route>
              <Route path="/ccshift" element={<Navigate to="/admin/shifts" replace />} />
            </Route>

          </Routes>
        </UserProvider>
    </BrowserRouter>
  )
}

export default App;
