// UC-63/64: distinguish an unassigned account from a room outside the current shift.
export function RoomAssignmentNotice({ loading, hasRoom, canManage }) {
  if (loading || (hasRoom && canManage)) return null;
  return <p role="status" className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
    {hasRoom
      ? 'Bạn không có ca làm việc vào lúc này. Bạn chỉ xem được danh sách, không gọi được bệnh nhân mới.'
      : 'Bạn chưa được phân công vào phòng nào. Vui lòng liên hệ quản trị viên.'}
  </p>;
}
