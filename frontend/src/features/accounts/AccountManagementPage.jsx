import { ROLE_LABELS } from './accountData';
import { ConfirmModal } from "../../components/ConfirmModal";
import { fromApi, isUuid, accountRequest } from "./useAccounts";
import { Navigate, generatePath } from "react-router";
import { toast } from "sonner";
import { AdminLayout } from "../../layouts/AdminLayout";
import { ROUTES } from "../../routes/routes";
import { apiClient } from "../../apis/session";
import { ProfileView } from "../profile/ProfileView";
import { createAccountApi } from "./accountApi";
import { accountErrorMessage, accountFieldErrors, msg47 } from "./useAccountForm";
import { AccountDetailView } from "./AccountDetailView";
import { AccountResetPasswordModal } from "./AccountResetPasswordModal";
import { NationalPrescriberPanel } from "./NationalPrescriberPanel";
import { AccountCreateView } from "./AccountCreateView";
import { AccountEditView } from "./AccountEditView";
import { AccountAssignRoleView } from "./AccountAssignRoleView";
import { AccountListView } from './AccountListView';
import { LockAccountModal } from './LockAccountModal';
import { useAccountManagement } from './useAccountManagement';

const defaultAccountApi = createAccountApi(apiClient);
const { ADMIN } = ROUTES;
const MSG46 = "Không thể thực hiện thao tác này đối với tài khoản Admin.";

const statusBox = "bg-white rounded-2xl border border-slate-200/70 p-10 text-center text-sm text-slate-500";

export function AccountManagementPage({
  currentAdmin,
  onLogout,
  onChangePassword,
  notice,
  accountApi = defaultAccountApi,
}) {
  const {
    accounts,
    confirmDialog,
    detail,
    goBack,
    lockTarget,
    matchedView,
    navigate,
    openDetail,
    profile,
    reloadAccounts,
    resetPasswordFor,
    selected,
    setConfirmDialog,
    setLockTarget,
    setProfile,
    setResetPasswordFor,
    showList,
    table,
    view,
  } = useAccountManagement({ accountApi });

  // Đăng nhập làm tăng version của tài khoản, nên lấy version mới nhất ngay trước khi gửi
  // để tránh lỗi CONCURRENT_MODIFICATION (MSG75).
  async function latestVersion(account) {
    return fromApi(await accountApi.detail(account.id)).version;
  }

  function applyUpdate(account) {
    detail.saveDetail(account);
    reloadAccounts();
  }

  // UC-7: tài khoản mới ở trạng thái ACTIVE và phải đổi mật khẩu một lần.
  async function createAccount(form) {
    const created = await accountApi.create({
      username: form.username.trim().toLowerCase(),
      role: form.role,
      ...accountRequest(form),
      passwordMode: form.passwordMode || "GENERATE",
      initialPassword: form.passwordMode === "MANUAL" ? form.initialPassword : null,
      submissionId: crypto.randomUUID(),
    });
    const account = fromApi(await accountApi.detail(created.accountId));
    table.setPage(1);
    applyUpdate(account);
    return { account, temporaryPassword: created.temporaryPassword };
  }

  // UC-8: chỉ bác sĩ có mã liên thông và số định danh (BR-59-16); vai trò khác luôn gửi null.
  async function saveAccount(account, form) {
    const isDoctor = account.role === "DOCTOR";
    const updated = await accountApi.update(account.id, {
      ...accountRequest(form),
      maLienthongBacsi: isDoctor ? form.maLienthongBacsi.trim() || null : null,
      citizenId: isDoctor ? (form.citizenId || "").trim() || null : null,
      version: account.version,
    });
    applyUpdate(fromApi(updated));
    goBack();
  }

  // UC-9: đổi vai trò, gỡ phân công phòng cũ nếu có.
  async function assignRole(account, role, professional = {}) {
    const body = { newRole: role, expectedRole: account.role, ...professional };
    let check;
    try {
      check = await accountApi.checkRoleChange(account.id, body);
    } catch (error) {
      // UC-09 EF-03: lỗi học hàm/chứng chỉ hiện ngay dưới ô nhập.
      const { title, practiceLicenseNo } = accountFieldErrors(error);
      if (title || practiceLicenseNo) {
        return { fieldErrors: { ...(title && { title }), ...(practiceLicenseNo && { practiceLicenseNo }) } };
      }
      toast.error(accountErrorMessage(error, { action: "đổi vai trò", fullName: account.fullName }));
      return;
    }

    if (check.visitsInProgress + check.ordersInProgress > 0) {
      toast.error(`Không thể đổi vai trò: còn ${check.visitsInProgress} lượt khám và ${check.ordersInProgress} chỉ định đang xử lý.`);
      return;
    }

    const hadRoom = account.role === "DOCTOR" || account.role === "TECHNICIAN";
    const needsRoom = role === "DOCTOR" || role === "TECHNICIAN";
    const lines = [
      `Đổi vai trò của ${account.username}: ${ROLE_LABELS[account.role]} → ${ROLE_LABELS[role]}?`,
      hadRoom && account.roomName ? `Phân công phòng ${account.roomName} sẽ bị gỡ.` : null,
      "Mọi phiên đăng nhập của tài khoản sẽ bị đăng xuất.",
    ];

    setConfirmDialog({
      title: "Xác nhận đổi vai trò",
      description: lines.filter(Boolean).join("\n"),
      confirmText: "Đổi vai trò",
      variant: "mint",
      onConfirm: async () => {
        try {
          applyUpdate(fromApi(await accountApi.changeRole(account.id, body)));
          toast.success(`Đã đổi vai trò của ${account.username} thành ${ROLE_LABELS[role]}`);
          setConfirmDialog(null);
          // Phân công phòng là thao tác riêng (UC-15) ở màn chi tiết.
          if (needsRoom) {
            toast.info(`Có thể phân công phòng cho ${account.username} từ màn hình chi tiết tài khoản.`, { duration: 5000 });
          }
          openDetail(account.id);
        } catch (error) {
          toast.error(accountErrorMessage(error, { action: "đổi vai trò", fullName: account.fullName }));
        }
      },
    });
  }

  // UC-10: khóa cần lý do và không được còn việc đang làm; mở khóa chỉ cần xác nhận.
  async function toggleLock(account) {
    if (account.role === "ADMIN") {
      toast.error(MSG46);
      return;
    }

    if (account.status === "ACTIVE") {
      try {
        const work = await accountApi.workInProgress(account.id);
        if (work.visitsInProgress + work.ordersInProgress > 0) {
          toast.error(msg47(account.fullName));
          return;
        }
      } catch (error) {
        toast.error(accountErrorMessage(error, { action: "khóa", fullName: account.fullName }));
        return;
      }
      setLockTarget(account);
      return;
    }

    setConfirmDialog({
      title: "Mở khóa tài khoản",
      description: `Bạn có chắc chắn muốn mở khóa tài khoản ${account.username} không?`, // MSG06
      confirmText: "Mở khóa",
      variant: "mint",
      onConfirm: async () => {
        try {
          applyUpdate(fromApi(await accountApi.unlock(account.id, {
            expectedStatus: account.status,
            expectedVersion: await latestVersion(account),
          })));
          toast.success(`Đã mở khóa tài khoản ${account.username}`);
          setConfirmDialog(null);
        } catch (error) {
          toast.error(accountErrorMessage(error, { action: "mở khóa" }));
        }
      },
    });
  }

  async function lockAccount(reason) {
    const account = lockTarget;
    try {
      applyUpdate(fromApi(await accountApi.lock(account.id, {
        reason,
        expectedStatus: account.status,
        expectedVersion: await latestVersion(account),
      })));
      toast.success(`Đã khóa tài khoản ${account.username}`);
      setLockTarget(null);
    } catch (error) {
      toast.error(accountErrorMessage(error, { action: "khóa", fullName: account.fullName }));
    }
  }

  // UC-11
  async function resetPassword(account, request) {
    const result = await accountApi.resetPassword(account.id, {
      ...request,
      expectedVersion: await latestVersion(account),
    });
    applyUpdate(fromApi(await accountApi.detail(account.id)));
    return result;
  }

  const isSelf = (account) => account.username === currentAdmin?.username;
  const self = profile || accounts.find(isSelf) || { status: "ACTIVE", ...currentAdmin };

  if (!matchedView) {
    return <Navigate to={ADMIN.ACCOUNTS} replace />;
  }

  let subPage = null;
  if (view.name === "create") {
    subPage = (
      <AccountCreateView
        accounts={accounts}
        onCreate={createAccount}
        onCancel={goBack}
        onGoToList={showList}
        onViewDetail={(id) => openDetail(id, { replace: true })}
      />
    );
  } else if (view.name === "profile") {
    subPage = profile ? (
      <ProfileView
        key={self.id}
        account={self}
        accounts={accounts}
        onSave={async (contact) => setProfile(fromApi(await accountApi.updateProfile(contact.phone, contact.email)))}
        onCancel={goBack}
        onChangePassword={onChangePassword}
      />
    ) : (
      <section role="status" className={statusBox}>Đang tải hồ sơ…</section>
    );
  } else if (selected && view.name !== "detail") {
    // Admin và chính mình không sửa ở đây; tài khoản bị khóa vẫn sửa, đổi vai trò được (UC-08, UC-09 AF-05).
    const blocked =
      (view.name === "edit" && (isSelf(selected) || selected.role === "ADMIN")) ||
      (view.name === "assign-role" && selected.role === "ADMIN");
    if (blocked) {
      subPage = <Navigate to={generatePath(ADMIN.ACCOUNT_DETAIL, { id: selected.id })} replace />;
    } else if (view.name === "edit") {
      subPage = (
        <AccountEditView
          key={`${selected.id}-${selected.updatedAt}`}
          account={selected}
          accounts={accounts}
          isSelf={isSelf(selected)}
          onSave={(form) => saveAccount(selected, form)}
          onCancel={goBack}
          onGoToList={showList}
          onViewDetail={() => openDetail(selected.id)}
          onToggleLock={() => toggleLock(selected)}
        />
      );
    } else {
      subPage = (
        <AccountAssignRoleView
          account={selected}
          onCancel={() => openDetail(selected.id)}
          onGoToList={showList}
          onAssign={(role, professional) => assignRole(selected, role, professional)}
        />
      );
    }
  } else if (selected) {
    subPage = (
      <>
        <AccountDetailView
          account={selected}
          loginEvents={detail.activities}
          changeHistory={detail.changeHistory}
          historyPage={detail.historyPage}
          onHistoryPageChange={detail.setHistoryPage}
          accountNames={new Map(accounts.map((item) => [item.id, item.username]))}
          workInProgress={detail.workInProgress}
          isSelf={isSelf(selected)}
          onBack={goBack}
          onGoToList={showList}
          onEdit={() => navigate(generatePath(ADMIN.ACCOUNT_EDIT, { id: selected.id }))}
          onAssignRole={() => navigate(generatePath(ADMIN.ACCOUNT_ASSIGN_ROLE, { id: selected.id }))}
          onToggleLock={() => toggleLock(selected)}
          onResetPassword={() => setResetPasswordFor(selected.id)}
        />
        {selected.role === "DOCTOR" && !isSelf(selected) && (
          <NationalPrescriberPanel
            account={selected}
            accountApi={accountApi}
            onUpdated={(updated) => {
              const account = fromApi(updated);
              detail.saveDetail(account);
              toast.success(account.lienthongAddedAt
                ? "Đã thêm bác sĩ vào cơ sở trên Hệ thống đơn thuốc quốc gia."
                : "Đã xóa bác sĩ khỏi cơ sở trên Hệ thống đơn thuốc quốc gia.");
            }}
          />
        )}
        {resetPasswordFor === selected.id && !isSelf(selected) && (
          <AccountResetPasswordModal
            account={selected}
            onReset={(request) => resetPassword(selected, request)}
            onClose={() => setResetPasswordFor(null)}
          />
        )}
      </>
    );
  } else if (isUuid(view.id) && !detail.isMissing) {
    subPage = <section role="status" className={statusBox}>Đang tải thông tin tài khoản…</section>;
  } else if (view.id !== undefined) {
    subPage = (
      <section className="bg-white rounded-2xl border border-slate-200/70 shadow-2xs p-10 text-center">
        <h1 className="text-xl! font-extrabold! text-[#1b2533]">Không tìm thấy tài khoản.</h1>
        <p className="text-sm text-slate-500 mt-1">Tài khoản không tồn tại hoặc đường dẫn không đúng.</p>
        <button
          type="button"
          onClick={showList}
          className="mt-5 px-4 py-2.5 text-sm font-semibold text-white bg-[#127e7a] hover:bg-[#0e6b67] rounded-xl cursor-pointer"
        >
          Về danh sách tài khoản
        </button>
      </section>
    );
  }

  function handleNavigate(key) {
    if (key === "accounts") showList();
    else if (key === "departments" || key === "rooms") navigate(ADMIN.DEPARTMENTS);
    else if (ADMIN[key.toUpperCase()]) navigate(ADMIN[key.toUpperCase()]);
  }

  return (
    <AdminLayout
      currentAdmin={currentAdmin}
      onLogout={onLogout}
      onChangePassword={onChangePassword}
      onOpenProfile={() => navigate(ADMIN.PROFILE)}
      onNavigate={handleNavigate}
      activeKey="accounts"
    >
      {subPage ? (
        <div className="px-6 pb-8">{subPage}</div>
      ) : (
        <AccountListView
          accounts={accounts}
          table={table}
          notice={notice}
          onHome={() => navigate(ADMIN.DASHBOARD)}
          onCreate={() => navigate(ADMIN.ACCOUNT_CREATE)}
          onView={openDetail}
        />
      )}

      {confirmDialog && (
        <ConfirmModal
          isOpen
          title={confirmDialog.title}
          description={confirmDialog.description}
          confirmText={confirmDialog.confirmText}
          variant={confirmDialog.variant}
          onConfirm={confirmDialog.onConfirm}
          onClose={() => setConfirmDialog(null)}
        />
      )}
      {lockTarget && (
        <LockAccountModal account={lockTarget} onConfirm={lockAccount} onClose={() => setLockTarget(null)} />
      )}
    </AdminLayout>
  );
}

export default AccountManagementPage;
