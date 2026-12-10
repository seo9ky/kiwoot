"use client";

import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import { Img } from "@/components/community/Img";
import {
  dayLabel,
  dayRangeLabel,
  pickDay,
  type DayRange,
  monthGrid,
  NO_FILTER,
  searchSectors,
  sectorSummary,
  type BoardFilter,
} from "@/lib/board-filter";

// 08 둥지 목록의 조회 시트(피그마 09 조회 토글 · 10 섹터 선택 · 11 날짜 선택).
// 09에서 고친 값은 '적용'을 눌러야 목록에 걸려요. 09에서 들어간 10 · 11의 '적용'은 09로 돌아가요.
// 08 '전체 보기' 카드의 섹터로 찾기 · 날짜로 찾기로 바로 연 10 · 11은 '적용' 한 번에 목록에 걸고 닫혀요.
// 시트가 뜨면 초점이 시트로 가고, Tab은 시트 안에서만 돌고, Esc로 닫히고, 닫히면 연 버튼으로 돌아가요.

const GRADIENT = "bg-linear-to-r from-[#6e5cff] to-[#c643fe]";
// 미니 팝업 모양(12/10 석이 요청): 08 둥지 보관함은 필터 아이콘 아래 작은 목록에서 섹터 · 날짜를 고르면
// 아래 시트 대신 화면 가운데 작은 창으로 떠요. 안의 내용(10 섹터 · 11 날짜)은 시트와 같아요.
const PopupContext = createContext(false);
export type SheetPage = "main" | "sector" | "date";
const WEEKDAYS = ["일", "월", "화", "수", "목", "금", "토"];

export function BoardFilterSheet({
  value,
  sectors,
  nestDays,
  today,
  start = "main",
  returnFocus,
  onApply,
  onClose,
  popup = false,
}: {
  value: BoardFilter;
  sectors: string[]; // 섹터 이름 62개(정렬된 것)
  nestDays: ReadonlySet<string>; // 둥지가 열린 날(서울 날짜)
  today: string; // 서비스의 오늘(서울 날짜)
  start?: SheetPage; // 08 '전체 보기' 카드의 섹터로 찾기 · 날짜로 찾기는 10 · 11부터 열어요
  returnFocus?: RefObject<HTMLElement | null>; // 연 버튼이 안 보이면 닫힌 뒤 초점이 갈 곳(조회 버튼)
  onApply: (f: BoardFilter) => void;
  onClose: () => void;
  popup?: boolean; // 화면 가운데 작은 창으로(아래 시트 대신)
}) {
  const [draft, setDraft] = useState<BoardFilter>(value);
  const [page, setPage] = useState<SheetPage>(start);
  const direct = start !== "main"; // 10 · 11을 바로 열었어요(뒤에 09가 없어요)
  const box = useRef<HTMLDivElement>(null);
  const back = () => (direct ? onClose() : setPage("main"));

  // 닫히면 연 버튼으로 초점을 돌려줘요. 그 버튼이 숨었으면(다른 화면에서 왔으면) 조회 버튼으로.
  useEffect(() => {
    const opener =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    const fallback = returnFocus?.current ?? null;
    return () => {
      const target =
        opener?.isConnected && opener.getClientRects().length > 0
          ? opener
          : fallback;
      target?.focus({ preventScroll: true });
    };
  }, [returnFocus]);

  // 시트(09 · 10 · 11)가 바뀔 때마다 초점을 그 시트로 옮겨요.
  useEffect(() => {
    box.current
      ?.querySelector<HTMLElement>('[role="dialog"]')
      ?.focus({ preventScroll: true });
  }, [page]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        if (page === "main" || direct) onClose();
        else setPage("main");
        return;
      }
      if (e.key !== "Tab") return;
      // Tab · Shift+Tab은 시트 안에서만 돌아요.
      const dialog = box.current?.querySelector<HTMLElement>('[role="dialog"]');
      if (!dialog) return;
      const items = [
        ...dialog.querySelectorAll<HTMLElement>(
          "button:not([disabled]), input, a[href], [tabindex]:not([tabindex='-1'])",
        ),
      ].filter((el) => el.getClientRects().length > 0);
      if (items.length === 0) return;
      const first = items[0];
      const last = items[items.length - 1];
      const now = document.activeElement;
      if (!dialog.contains(now)) {
        e.preventDefault();
        (e.shiftKey ? last : first).focus();
      } else if (e.shiftKey && (now === first || now === dialog)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && now === last) {
        e.preventDefault();
        first.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [page, direct, onClose]);

  return (
    <PopupContext.Provider value={popup}>
      <div className="fixed inset-0 z-40 flex justify-center">
        {/* 어두운 바탕을 누르면 닫혀요(손가락용). 화면 읽기 · 키보드는 시트의 닫기 버튼과 Esc를 써요. */}
        <button
          type="button"
          aria-hidden
          tabIndex={-1}
          onClick={onClose}
          className="absolute inset-0 bg-black/40"
        />
        <div
          ref={box}
          className={`pointer-events-none relative flex w-full max-w-[440px] flex-col ${popup ? "justify-center px-[20px]" : "justify-end"}`}
        >
          {page === "main" && (
            <MainSheet
              draft={draft}
              setDraft={setDraft}
              onSector={() => setPage("sector")}
              onDate={() => setPage("date")}
              onApply={() => onApply(draft)}
              onClose={onClose}
            />
          )}
          {page === "sector" && (
            <SectorSheet
              all={sectors}
              initial={draft.sectors}
              onApply={(s) => {
                if (direct) return onApply({ ...draft, sectors: s });
                setDraft({ ...draft, sectors: s });
                setPage("main");
              }}
              onClose={back}
            />
          )}
          {page === "date" && (
            <DateSheet
              initial={
                draft.dayFrom && draft.dayTo
                  ? { from: draft.dayFrom, to: draft.dayTo }
                  : null
              }
              nestDays={nestDays}
              today={today}
              onApply={(r) => {
                const next = { ...draft, dayFrom: r?.from ?? null, dayTo: r?.to ?? null };
                if (direct) return onApply(next);
                setDraft(next);
                setPage("main");
              }}
              onClose={back}
            />
          )}
        </div>
      </div>
    </PopupContext.Provider>
  );
}

// 시트 틀: 손잡이 · 제목 줄 · 내용 · 아래 버튼 두 개(초기화 · 적용)
function Sheet({
  title,
  sub,
  label,
  closeLabel,
  onClose,
  onReset,
  applyText,
  onApply,
  children,
}: {
  title: string;
  sub?: string;
  label: string;
  closeLabel: string;
  onClose: () => void;
  onReset: () => void;
  applyText: string;
  onApply: () => void;
  children: ReactNode;
}) {
  const popup = useContext(PopupContext);
  return (
    <section
      role="dialog"
      aria-modal="true"
      aria-label={label}
      tabIndex={-1}
      className={`pointer-events-auto flex w-full flex-col overflow-clip bg-white tracking-[-0.02em] outline-none ${
        popup
          ? "max-h-[min(78dvh,620px)] rounded-[24px] pt-[8px] pb-[12px] shadow-[0_12px_40px_rgba(34,20,90,0.22)]"
          : "max-h-[92dvh] rounded-t-[28px] pb-[max(env(safe-area-inset-bottom),12px)]"
      }`}
    >
      {!popup && (
        <div className="flex h-[16px] shrink-0 items-center justify-center">
          <i className="h-[4px] w-[36px] rounded-[2px] bg-[#e2e2e2]" />
        </div>
      )}
      <div className="flex h-[48px] shrink-0 items-center justify-between px-[20px]">
        <div className="flex items-center gap-[8px] whitespace-nowrap">
          <h2 className="text-[18px] leading-[26px] font-bold text-[#222]">
            {title}
          </h2>
          {sub && (
            <span className="text-[12px] leading-[17px] text-[#999]">
              {sub}
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label={closeLabel}
          className="size-[20px]"
        >
          <Img
            src="/figma/09/icon-close.svg"
            width={20}
            height={20}
            className="size-[20px]"
          />
        </button>
      </div>
      {children}
      <div className="flex h-[70px] shrink-0 items-center gap-[8px] px-[20px] pt-[12px] pb-[8px]">
        <button
          type="button"
          onClick={onReset}
          className="flex h-[50px] w-[104px] shrink-0 items-center justify-center rounded-[14px] bg-[#f5f5f5] text-[16px] leading-[21px] font-medium text-[#555]"
        >
          초기화
        </button>
        <button
          type="button"
          onClick={onApply}
          className="flex h-[50px] min-w-0 flex-1 items-center justify-center rounded-[14px] bg-[#001e5a] text-[16px] leading-[21px] font-bold whitespace-nowrap text-white"
        >
          {applyText}
        </button>
      </div>
    </section>
  );
}

// 09 조회 토글
function MainSheet({
  draft,
  setDraft,
  onSector,
  onDate,
  onApply,
  onClose,
}: {
  draft: BoardFilter;
  setDraft: (f: BoardFilter) => void;
  onSector: () => void;
  onDate: () => void;
  onApply: () => void;
  onClose: () => void;
}) {
  const sectorValue = sectorSummary(draft.sectors);
  return (
    <Sheet
      title="조회"
      label="조회 조건"
      closeLabel="조회 닫기"
      onClose={onClose}
      onReset={() => setDraft(NO_FILTER)}
      applyText="적용"
      onApply={onApply}
    >
      <ToggleRow
        title="스크랩한 둥지만"
        sub="책갈피를 눌러 둔 둥지"
        on={draft.scrapOnly}
        onChange={(v) => setDraft({ ...draft, scrapOnly: v })}
      />
      <ToggleRow
        title="참여한 둥지만"
        sub="열려 있을 때 들어가 투표 · 채팅 · 모이를 남긴 둥지"
        on={draft.joinedOnly}
        onChange={(v) => setDraft({ ...draft, joinedOnly: v })}
      />
      <LinkRow
        title="섹터별 조회"
        sub="여러 개를 고르면 모두 든 둥지만 보여요"
        value={sectorValue ?? "전체 섹터"}
        active={sectorValue !== null}
        onClick={onSector}
      />
      <LinkRow
        title="날짜별 조회"
        sub="하루 또는 기간을 골라요"
        value={
          draft.dayFrom && draft.dayTo
            ? dayRangeLabel(draft.dayFrom, draft.dayTo)
            : "전체 기간"
        }
        active={draft.dayFrom !== null}
        onClick={onDate}
      />
    </Sheet>
  );
}

function RowText({ title, sub }: { title: string; sub: string }) {
  return (
    <span className="flex flex-col items-start gap-px text-left whitespace-nowrap">
      <span className="text-[16px] leading-[21px] font-medium text-[#222]">
        {title}
      </span>
      <span className="text-[12px] leading-[17px] text-[#999]">{sub}</span>
    </span>
  );
}

function ToggleRow({
  title,
  sub,
  on,
  onChange,
}: {
  title: string;
  sub: string;
  on: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      onClick={() => onChange(!on)}
      className="flex h-[64px] w-full shrink-0 items-center justify-between border-b border-[#f1f1f4] px-[20px]"
    >
      <RowText title={title} sub={sub} />
      <span
        className={`relative h-[28px] w-[64px] shrink-0 rounded-[14px] transition-colors ${on ? "bg-[#6a42de]" : "bg-[#e2e2e2]"}`}
      >
        <i
          className={`absolute top-1/2 h-[24px] w-[38px] -translate-y-1/2 rounded-[12px] bg-white shadow-[0px_0px_1px_0px_rgba(0,0,0,0.06),0px_2px_5px_0px_rgba(0,0,0,0.16)] transition-[left] ${on ? "left-[24px]" : "left-[2px]"}`}
        />
      </span>
    </button>
  );
}

function LinkRow({
  title,
  sub,
  value,
  active,
  onClick,
}: {
  title: string;
  sub: string;
  value: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex h-[64px] w-full shrink-0 items-center justify-between border-b border-[#f1f1f4] px-[20px]"
    >
      <RowText title={title} sub={sub} />
      <span className="flex items-center gap-[4px] whitespace-nowrap">
        <span
          className={`text-[14px] leading-[18px] ${active ? "font-medium text-[#6a42de]" : "text-[#999]"}`}
        >
          {value}
        </span>
        <Img
          src="/figma/09/icon-chevron-right.svg"
          width={14}
          height={14}
          className="size-[14px]"
        />
      </span>
    </button>
  );
}

// 10 섹터 선택
function SectorSheet({
  all,
  initial,
  onApply,
  onClose,
}: {
  all: string[];
  initial: string[];
  onApply: (s: string[]) => void;
  onClose: () => void;
}) {
  const [picked, setPicked] = useState<string[]>(initial);
  const [query, setQuery] = useState("");
  const q = query.trim();
  const shown = searchSectors(all, q);
  const toggle = (s: string) =>
    setPicked((p) => (p.includes(s) ? p.filter((x) => x !== s) : [...p, s]));

  return (
    <Sheet
      title="섹터 선택"
      sub={`${all.length}개 · 여러 개를 고르면 모두 든 둥지만`}
      label="섹터 선택"
      closeLabel="섹터 선택 닫기"
      onClose={onClose}
      onReset={() => setPicked([])}
      applyText={
        picked.length > 0 ? `${picked.length}개 섹터 적용` : "전체 섹터 적용"
      }
      onApply={() => onApply(picked)}
    >
      <div className="flex h-[50px] shrink-0 items-center px-[20px] pt-[2px] pb-[6px]">
        <label className="flex h-[42px] min-w-0 flex-1 items-center gap-[8px] rounded-[16px] bg-[#f5f5f5] px-[14px]">
          <Img
            src="/figma/08/icon-search.svg"
            width={18}
            height={18}
            className="size-[18px] shrink-0"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="섹터 이름 검색"
            aria-label="섹터 이름 검색"
            className="min-w-0 flex-1 bg-transparent text-[14px] leading-[20px] text-[#222] outline-none placeholder:text-[#bbb]"
          />
        </label>
      </div>
      <p className="flex h-[30px] shrink-0 items-center gap-[6px] px-[20px] py-[4px] text-[14px] leading-[18px] whitespace-nowrap">
        <span className="text-[#666]">선택한 섹터</span>
        <span className="font-bold text-[#6a42de]">{picked.length}개</span>
      </p>
      <div className="min-h-0 flex-1 overflow-y-auto px-[20px] pt-[6px] pb-[8px]">
        {shown.length === 0 ? (
          <p className="py-[12px] text-[14px] text-[#999]">
            &quot;{q}&quot;가 든 섹터가 없어요.
          </p>
        ) : (
          <div className="flex flex-wrap content-start gap-[8px]">
            {shown.map((s) => {
              const on = picked.includes(s);
              return (
                <button
                  key={s}
                  type="button"
                  aria-pressed={on}
                  onClick={() => toggle(s)}
                  className={`rounded-[17px] px-[12px] py-[7px] text-[14px] leading-[18px] whitespace-nowrap ${on ? `${GRADIENT} font-medium text-white` : "bg-[#f5f5f5] text-[#444]"}`}
                >
                  {s}
                </button>
              );
            })}
          </div>
        )}
      </div>
    </Sheet>
  );
}

// 11 날짜 선택: 하루 또는 기간을 골라요(12/10 석이 요청, `pickDay`). 한 날을 누르면 그날 하루, 이어서 다른 날을
// 누르면 두 날 사이 기간(양 끝 포함), 기간이 있을 때 누르면 새로 하루부터예요. 달을 넘겨 다른 달 날도 고를 수 있어요.
// 점은 둥지가 열린 날, 테두리는 오늘이에요.
// 12/10 석이 요청: 달력은 늘 6주 자리라(5주인 달은 빈 줄) 창 높이와 아래 버튼 자리가 달마다 같아요.
// 2026년 1월 앞으로는 넘어가지 않고(둥지가 2026년 1월 발언부터 있어요), 오늘 뒤 날짜와 2026년 1월 1일 앞 날짜는
// 고를 수 없어요. 고를 수 없는 날은 흐린 글씨에 취소선, 누르지 못해요(이번 달이 아닌 날의 흐린 글씨보다 더 옅게).
const FIRST_DAY = "2026-01-01";
const GRID_WEEKS = 6;
function DateSheet({
  initial,
  nestDays,
  today,
  onApply,
  onClose,
}: {
  initial: DayRange;
  nestDays: ReadonlySet<string>;
  today: string;
  onApply: (r: DayRange) => void;
  onClose: () => void;
}) {
  const [picked, setPicked] = useState<DayRange>(initial);
  const start = (initial?.to ?? today).split("-").map(Number);
  const [ym, setYm] = useState({ y: start[0], m: start[1] });
  const [ty, tm] = today.split("-").map(Number);
  const canNext = ym.y < ty || (ym.y === ty && ym.m < tm);
  const [fy, fm] = FIRST_DAY.split("-").map(Number);
  const canPrev = ym.y > fy || (ym.y === fy && ym.m > fm);
  const weeks = monthGrid(ym.y, ym.m);
  const move = (delta: number) =>
    setYm(({ y, m }) => {
      const n = y * 12 + (m - 1) + delta;
      return { y: Math.floor(n / 12), m: (n % 12) + 1 };
    });

  return (
    <Sheet
      title="날짜 선택"
      label="날짜 선택"
      closeLabel="날짜 선택 닫기"
      onClose={onClose}
      onReset={() => setPicked(null)}
      applyText={
        picked ? `${dayRangeLabel(picked.from, picked.to)} 적용` : "전체 기간 적용"
      }
      onApply={() => onApply(picked)}
    >
      <div className="flex h-[40px] shrink-0 items-center justify-center gap-[20px]">
        <button
          type="button"
          onClick={() => canPrev && move(-1)}
          disabled={!canPrev}
          aria-label="이전 달"
          className={`size-[20px] ${canPrev ? "" : "cursor-default"}`}
        >
          <Img
            src={
              canPrev
                ? "/figma/09/icon-prev-month.svg"
                : "/figma/09/icon-next-month.svg"
            }
            width={20}
            height={20}
            className={`size-[20px] ${canPrev ? "" : "rotate-180"}`}
          />
        </button>
        <span
          aria-live="polite"
          className="text-[16px] leading-[22px] font-bold whitespace-nowrap text-[#222]"
        >
          {ym.y}년 {ym.m}월
        </span>
        <button
          type="button"
          onClick={() => canNext && move(1)}
          disabled={!canNext}
          aria-label="다음 달"
          className={`size-[20px] ${canNext ? "" : "cursor-default"}`}
        >
          <Img
            src={
              canNext
                ? "/figma/09/icon-prev-month.svg"
                : "/figma/09/icon-next-month.svg"
            }
            width={20}
            height={20}
            className={`size-[20px] ${canNext ? "rotate-180" : ""}`}
          />
        </button>
      </div>
      <div className="flex shrink-0 flex-col px-[20px]" role="grid">
        <div className="flex h-[28px]" role="row">
          {WEEKDAYS.map((w, i) => (
            <span
              key={w}
              role="columnheader"
              className={`flex flex-1 items-center justify-center text-[12px] leading-[17px] ${i === 0 ? "text-[#e22d72]" : i === 6 ? "text-[#1c4fde]" : "text-[#999]"}`}
            >
              {w}
            </span>
          ))}
        </div>
        {weeks.map((week) => (
          <div key={week[0].day} className="flex h-[48px]" role="row">
            {week.map((d) => {
              const edge =
                picked !== null && (d.day === picked.from || d.day === picked.to);
              const inside =
                picked !== null && d.day > picked.from && d.day < picked.to;
              const isRange = picked !== null && picked.from !== picked.to;
              const sel = edge || inside;
              const isToday = d.day === today;
              const off = d.day > today || d.day < FIRST_DAY;
              const has = !off && nestDays.has(d.day);
              // 이번 달이 아닌 날은 흐리게(12/6 석이. 피그마 11은 같은 색). 고를 수 없는 날은 더 옅게 + 취소선(12/10).
              const dayColor = off
                ? "text-[#d4d2dc] line-through decoration-[#d4d2dc]"
                : d.inMonth
                  ? "text-[#222]"
                  : "text-[#bbb]";
              return (
                <button
                  key={d.day}
                  type="button"
                  role="gridcell"
                  aria-selected={sel}
                  disabled={off}
                  aria-disabled={off}
                  aria-label={`${dayLabel(d.day)}${off ? ", 고를 수 없음" : ""}${has ? ", 둥지 있음" : ""}${isToday ? ", 오늘" : ""}`}
                  onClick={() => !off && setPicked((p) => pickDay(p, d.day))}
                  className={`flex min-w-0 flex-1 flex-col items-center justify-center gap-[2px] ${off ? "cursor-not-allowed" : ""}`}
                >
                  {/* 기간이면 양 끝 사이를 연보라 띠로 이어요(12/10). */}
                  <span
                    className={`flex h-[32px] w-full items-center justify-center ${
                      isRange && (inside || edge)
                        ? `bg-[#ece6ff] ${d.day === picked?.from ? "rounded-l-[16px]" : ""} ${d.day === picked?.to ? "rounded-r-[16px]" : ""}`
                        : ""
                    }`}
                  >
                    <span
                      className={`flex size-[32px] items-center justify-center rounded-[16px] text-[14px] leading-[20px] ${edge ? `${GRADIENT} font-bold text-white` : inside ? "font-bold text-[#6a42de]" : isToday ? `border-[1.5px] border-[#6a42de] ${dayColor}` : dayColor}`}
                    >
                      {d.date}
                    </span>
                  </span>
                  <span className="size-[4px]">
                    {has && (
                      <Img
                        src="/figma/09/dot-nest.svg"
                        width={4}
                        height={4}
                        className="size-[4px]"
                      />
                    )}
                  </span>
                </button>
              );
            })}
          </div>
        ))}
        {/* 5주(또는 4주)인 달도 6주 자리를 채워 창 높이가 같게 */}
        {Array.from(
          { length: Math.max(0, GRID_WEEKS - weeks.length) },
          (_, i) => (
            <div key={`pad-${i}`} aria-hidden className="h-[48px]" />
          ),
        )}
      </div>
      <p className="flex h-[34px] shrink-0 items-center justify-center gap-[6px] px-[20px] pt-[8px] pb-[4px] text-[12px] leading-[17px] whitespace-nowrap text-[#999]">
        <Img
          src="/figma/09/dot-nest.svg"
          width={4}
          height={4}
          className="size-[4px]"
        />
        두 날을 차례로 누르면 기간이에요. 점은 둥지가 있던 날이에요.
      </p>
    </Sheet>
  );
}
