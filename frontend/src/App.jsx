
import { useEffect, useMemo, useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router';
import { createAccountApi } from './features/accounts/accountApi';
import { ChangePasswordForm } from './features/auth/ChangePasswordForm';
import { LoginPage } from './features/auth/LoginPage';
import { ProfileView } from './features/profile/ProfileView';
import { apiClient, sessionManager as defaultSessionManager } from './apis/session';
import { useSession } from './contexts/useSession';
import { ROLE_LABELS } from './features/accounts/accountData';
import { AdminLayout } from './layouts/AdminLayout';
import DashboardLayout from './layouts/DashboardLayout';
import AppRoutes from './routes/AppRoutes';
import { ROUTES } from './routes/routes';
import { ownProfileFromApi } from './features/profile/profileData';

const NOTICE_DURATION_MS = 4_000;

function homePathForRole(role) {
  switch (role?.toUpperCase().replace(/^ROLE_/, '')) {
    case 'ADMIN':
      return ROUTES.ADMIN.DASHBOARD;
    case 'CASHIER':
      return '/cashier';
    case 'RECEPTIONIST':
      return '/receptionist';
    case 'DOCTOR':
      return '/doctor/appointments';
    case 'TECHNICIAN':
      return '/technician/queue';
    default:
      return '/';
  }
}

export function App({
  sessionManager = defaultSessionManager,
  accountApi,
}) {
  const session = useSession(sessionManager);
  const navigate = useNavigate();
  const location = useLocation();

  const account = useMemo(
    () => accountApi ?? createAccountApi(apiClient),
    [accountApi],
  );

  const [changingPassword, setChangingPassword] = useState(false);
  const [showProfile, setShowProfile] = useState(false);
  const [profile, setProfile] = useState(null);
  const [profileError, setProfileError] = useState('');
  const [notice, setNotice] = useState(null);
  const [holdingLogin, setHoldingLogin] = useState(false);

  useEffect(() => {
    if (!notice) return undefined;
    const timer = window.setTimeout(() => setNotice(null), NOTICE_DURATION_MS);
    return () => window.clearTimeout(timer);
  }, [notice]);

  useEffect(() => {
    sessionManager.restore().catch((error) => {
      console.error('RESTORE FAILED:', error);
      sessionManager.clear();
    });
  }, [sessionManager]);

  useEffect(() => {
    if (session.status !== 'authenticated' || !showProfile) {
      return undefined;
    }

    const controller = new AbortController();

    account.profile(controller.signal)
      .then((value) => setProfile(ownProfileFromApi(value)))
      .catch((error) => {
        if (error.name !== 'AbortError') {
          setProfileError(error.message);
        }
      });

    return () => controller.abort();
  }, [account, session.status, showProfile]);

  if (session.status === 'restoring') {
    return (
      <main className="app-loading">
        <p role="status">Đang tải…</p>
      </main>
    );
  }

  if (session.status === 'anonymous' || holdingLogin) {
    const isPublicPaymentResult =
      location.pathname.startsWith('/payment/result') ||
      location.pathname.startsWith('/payment/success') ||
      location.pathname.startsWith('/payment/cancel');

    if (isPublicPaymentResult) {
      return (
        <AppRoutes
          session={session}
          account={account}
          notice={notice}
          onLogout={() => void sessionManager.logout()}
          onChangePassword={() => setChangingPassword(true)}
        />
      );
    }

    if (session.status === 'anonymous' && (
      location.pathname !== ROUTES.LOGIN || location.search || location.hash
    )) {
      return <Navigate to={ROUTES.LOGIN} replace />;
    }

    return (
      <LoginPage
        notice={session.reason === 'expired' ? 'Phiên đăng nhập của bạn đã hết hạn. Vui lòng đăng nhập lại.' : ''}
        onLogin={async (username, password) => {
          // Keep the login screen up after sign-in until it has played its success beat.
          setHoldingLogin(true);
          try {
            const loggedInSession = await sessionManager.login(username, password);
            return () => {
              setHoldingLogin(false);
              navigate(homePathForRole(loggedInSession.account?.role), { replace: true });
            };
          } catch (error) {
            setHoldingLogin(false);
            throw error;
          }
        }}
      />
    );
  }

  async function handlePasswordChanged() {
    setChangingPassword(false);
    setNotice('Đổi mật khẩu thành công.');
    await sessionManager.refresh();
    navigate(homePathForRole(session.account?.role), { replace: true });
  }

  const showPasswordForm =
    session.passwordChangeRequired || changingPassword;

  if (session.account.role === 'ADMIN' && showPasswordForm) {
    const closePasswordForm = session.passwordChangeRequired
      ? undefined
      : () => setChangingPassword(false);

    return (
      <AdminLayout
        currentAdmin={session.account}
        onLogout={() => void sessionManager.logout()}
        onChangePassword={() => setChangingPassword(true)}
        onOpenProfile={() => {
          setChangingPassword(false);
          navigate('/admin/profile');
        }}
        onNavigate={() => {
          if (session.passwordChangeRequired) return false;
          setChangingPassword(false);
          return true;
        }}
        activeKey="accounts"
      >
        <div className="px-6 pb-8 space-y-5">
          {session.passwordChangeRequired && (
            <p
              role="alert"
              className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800"
            >
              Bạn phải đổi mật khẩu trước khi tiếp tục.
            </p>
          )}

          <ChangePasswordForm
            onSubmit={(currentPassword, newPassword) =>
              account.changePassword(currentPassword, newPassword)
            }
            onChanged={() => void handlePasswordChanged()}
            onCancel={closePasswordForm}
            onOpenProfile={() => {
              setChangingPassword(false);
              navigate('/admin/profile');
            }}
          />
        </div>
      </AdminLayout>
    );
  }

  if (showPasswordForm) {
    const closePasswordForm = session.passwordChangeRequired
      ? undefined
      : () => setChangingPassword(false);

    return (
      <DashboardLayout
        currentUser={session.account}
        onLogout={() => void sessionManager.logout()}
        onChangePassword={() => setChangingPassword(true)}
        onOpenProfile={() => {
          setChangingPassword(false);
          const role = session.account?.role?.toUpperCase().replace(/^ROLE_/, '');
          if (role === 'CASHIER') navigate('/cashier/profile');
          else if (role === 'RECEPTIONIST') navigate('/receptionist/profile');
          else if (role === 'DOCTOR') navigate('/doctor/profile');
          else setShowProfile(true);
        }}
        onNavigate={() => {
          if (session.passwordChangeRequired) return false;
          setChangingPassword(false);
          return true;
        }}
      >
        <div className="space-y-5">
          {session.passwordChangeRequired && (
            <p
              role="alert"
              className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800"
            >
              Bạn phải đổi mật khẩu trước khi tiếp tục.
            </p>
          )}

          <ChangePasswordForm
            onSubmit={(currentPassword, newPassword) =>
              account.changePassword(currentPassword, newPassword)
          }
            onChanged={() => void handlePasswordChanged()}
            onCancel={closePasswordForm}
            onOpenProfile={() => {
              setChangingPassword(false);
              const role = session.account?.role?.toUpperCase().replace(/^ROLE_/, '');
              if (role === 'CASHIER') navigate('/cashier/profile');
              else if (role === 'RECEPTIONIST') navigate('/receptionist/profile');
              else if (role === 'DOCTOR') navigate('/doctor/profile');
              else setShowProfile(true);
            }}
          />
        </div>
      </DashboardLayout>
    );
  }

  const role = session.account?.role
    ?.toUpperCase()
    .replace(/^ROLE_/, '');

  if (!['ADMIN', 'CASHIER', 'RECEPTIONIST', 'DOCTOR', 'TECHNICIAN'].includes(role)) {
    return (
      <>
        <header className="app-header">
          <p className="app-name">Clinic Management System</p>

          <div className="app-header__actions">
            {!showPasswordForm && (
              <>
                <button
                  type="button"
                  className="button button--ghost"
                  onClick={() => {
                    setProfileError('');
                    setShowProfile((value) => !value);
                  }}
                >
                  {showProfile ? 'Trang chủ' : 'Hồ sơ cá nhân'}
                </button>
                <button
                  type="button"
                  className="button button--ghost"
                  onClick={() => setChangingPassword(true)}
                >
                  Đổi mật khẩu
                </button>
              </>
            )}

            <button
              type="button"
              className="button button--secondary"
              onClick={() => void sessionManager.logout()}
            >
              Đăng xuất
            </button>
          </div>
        </header>

        <main className="app-main">
          {!showProfile && (
            <h1>
              Xin chào {session.account.fullName} ({ROLE_LABELS[session.account.role] || session.account.role})
            </h1>
          )}

          {notice && (
            <p role="status" className="banner banner--success">
              {notice}
            </p>
          )}

          {showProfile && !profile && !profileError && <p role="status">Đang tải hồ sơ…</p>}
          {showProfile && profileError && <p role="alert">Không thể tải hồ sơ: {profileError}</p>}
          {showProfile && profile && (
            <ProfileView
              account={profile}
              accounts={[]}
              onSave={async (contact) => {
                const updated = await account.updateProfile(contact.phone, contact.email);
                setProfile(ownProfileFromApi(updated));
              }}
              onCancel={() => setShowProfile(false)}
              onChangePassword={() => setChangingPassword(true)}
            />
          )}
        </main>
      </>
    );
  }

  return (
    <>
      {notice && (
        <p role="status" className="banner banner--success">
          {notice}
        </p>
      )}

      <AppRoutes
        session={session}
        account={account}
        notice={notice}
        onLogout={() => void sessionManager.logout()}
        onChangePassword={() => setChangingPassword(true)}
      />
    </>
  );
}

export default App;
