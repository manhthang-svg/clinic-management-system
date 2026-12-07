import { Navigate } from 'react-router';
import { ROUTES } from './routes';

export default function HomeRedirect({ session }) {
    if (session.status === 'restoring') {
        return <p>Đang tải...</p>;
    }

    if (session.status === 'anonymous') {
        return <Navigate to="/login" replace />;
    }

    if (session.account?.role === 'CASHIER') {
        return <Navigate to={ROUTES.CASHIER.OVERVIEW} replace />;
    }

    if (session.account?.role === 'ADMIN') {
        return <Navigate to={ROUTES.ADMIN.DASHBOARD} replace />;
    }

    if (session.account?.role === 'RECEPTIONIST') {
        return <Navigate to={ROUTES.RECEPTIONIST.PATIENTS} replace />;
    }

    if (session.account?.role === 'DOCTOR') {
        return <Navigate to={ROUTES.DOCTOR.OVERVIEW} replace />;
    }

    if (session.account?.role === 'TECHNICIAN') {
        return <Navigate to={ROUTES.TECHNICIAN.QUEUE} replace />;
    }

    return <p>Role không được hỗ trợ: {session.account?.role}</p>;
}
