export function ScheduleLoader({ children }: { children: string }) {
  return (
    <div className="schedule-loader" role="status">
      <div className="loader-board" aria-hidden="true">
        <i /><i /><i />
      </div>
      <span>{children}</span>
    </div>
  );
}
