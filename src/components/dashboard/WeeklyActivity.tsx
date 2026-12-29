"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity,
  AlertCircle,
  Award,
  CalendarDays,
  CheckCircle2,
  RefreshCw,
  TrendingUp,
} from "lucide-react";

type DayActivity = {
  date: string;
  completed: number;
};

function getLocalDateKey(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

function parseDateKey(date: string) {
  const [year, month, day] = date.split("-").map(Number);
  return new Date(year, month - 1, day);
}

function formatDay(date: string) {
  return parseDateKey(date).toLocaleDateString(undefined, {
    weekday: "short",
  });
}

function formatFullDate(date: string) {
  return parseDateKey(date).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function getLastSevenDays() {
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  return Array.from({ length: 7 }, (_, index) => {
    const date = new Date(today);
    date.setDate(today.getDate() - (6 - index));

    return getLocalDateKey(date);
  });
}

export default function WeeklyActivity() {
  const [days, setDays] = useState<DayActivity[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const fetchActivity = useCallback(async (isRefresh = false) => {
    try {
      if (isRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }

      setError("");

      const response = await fetch("/api/dashboard/weekly-activity", {
        credentials: "include",
        cache: "no-store",
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.error || data.message || "Failed to load weekly activity.",
        );
      }

      const activityDays: DayActivity[] = Array.isArray(data.days)
        ? data.days
        : [];

      // Normalize the API response to exactly seven chronological days.
      const activityMap = new Map(
        activityDays.map((day) => [
          day.date,
          Math.max(0, Number(day.completed) || 0),
        ]),
      );

      const normalizedDays = getLastSevenDays().map((date) => ({
        date,
        completed: activityMap.get(date) ?? 0,
      }));

      setDays(normalizedDays);
    } catch (err) {
      console.error("Weekly activity error:", err);

      setError(
        err instanceof Error ? err.message : "Unable to load weekly activity.",
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchActivity();
  }, [fetchActivity]);

  const todayKey = getLocalDateKey(new Date());

  const total = useMemo(
    () => days.reduce((sum, day) => sum + day.completed, 0),
    [days],
  );

  const average = (total / 7).toFixed(1);

  const maxCompleted = Math.max(1, ...days.map((day) => day.completed));

  const todayActivity = days.find((day) => day.date === todayKey);

  const mostProductiveDay = useMemo(() => {
    if (total === 0) return null;

    return days.reduce((best, day) =>
      day.completed > best.completed ? day : best,
    );
  }, [days, total]);

  const hasActivity = total > 0;

  return (
    <section className="rounded-2xl border border-[#E8EAF0] bg-white p-5 shadow-sm transition-colors dark:border-slate-700 dark:bg-slate-900 sm:p-6">
      {/* HEADER */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#EEF1F8] dark:bg-slate-800">
              <Activity
                size={18}
                className="text-[#385F71] dark:text-indigo-400"
              />
            </div>

            <h2 className="text-lg font-bold text-[#202C45] dark:text-slate-100">
              Weekly Activity
            </h2>
          </div>

          <p className="mt-1 text-sm text-gray-500 dark:text-slate-400">
            Track your productivity over the last 7 days.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <span className="rounded-full bg-[#F3F5F9] px-3 py-1.5 text-xs font-semibold text-[#385F71] dark:bg-slate-800 dark:text-indigo-300">
            Last 7 days
          </span>

          <button
            type="button"
            onClick={() => fetchActivity(true)}
            disabled={refreshing || loading}
            title="Refresh activity"
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 text-slate-500 transition hover:bg-slate-50 hover:text-[#385F71] disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-indigo-300"
          >
            <RefreshCw size={16} className={refreshing ? "animate-spin" : ""} />
          </button>
        </div>
      </div>

      {/* LOADING */}
      {loading ? (
        <div className="space-y-5">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
            {[1, 2, 3].map((item) => (
              <div
                key={item}
                className="h-24 animate-pulse rounded-xl bg-gray-100 dark:bg-slate-800"
              />
            ))}
          </div>

          <div className="h-48 animate-pulse rounded-xl bg-gray-100 dark:bg-slate-800" />
        </div>
      ) : error ? (
        <div className="rounded-xl border border-red-100 bg-red-50 px-4 py-7 text-center dark:border-red-900 dark:bg-red-950/40">
          <AlertCircle
            size={26}
            className="mx-auto mb-2 text-red-500 dark:text-red-400"
          />

          <p className="text-sm font-medium text-red-700 dark:text-red-300">
            {error}
          </p>

          <button
            type="button"
            onClick={() => fetchActivity()}
            className="mt-3 inline-flex items-center gap-2 text-sm font-semibold text-red-700 hover:underline dark:text-red-300"
          >
            <RefreshCw size={14} />
            Try again
          </button>
        </div>
      ) : (
        <>
          {/* STATISTICS */}
          <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-3">
            <div className="rounded-xl border border-slate-100 bg-[#F8F9FC] p-4 dark:border-slate-700 dark:bg-slate-800">
              <div className="mb-2 flex items-center gap-2 text-sm text-gray-500 dark:text-slate-400">
                <CheckCircle2
                  size={16}
                  className="text-emerald-600 dark:text-emerald-400"
                />
                Completed tasks
              </div>

              <p className="text-2xl font-bold text-[#202C45] dark:text-slate-100">
                {total}
              </p>

              <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">
                During the last 7 days
              </p>
            </div>

            <div className="rounded-xl border border-slate-100 bg-[#F8F9FC] p-4 dark:border-slate-700 dark:bg-slate-800">
              <div className="mb-2 flex items-center gap-2 text-sm text-gray-500 dark:text-slate-400">
                <TrendingUp
                  size={16}
                  className="text-blue-600 dark:text-blue-400"
                />
                Daily average
              </div>

              <p className="text-2xl font-bold text-[#202C45] dark:text-slate-100">
                {average}
              </p>

              <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">
                Tasks per day
              </p>
            </div>

            <div className="col-span-2 rounded-xl border border-slate-100 bg-[#F8F9FC] p-4 dark:border-slate-700 dark:bg-slate-800 lg:col-span-1">
              <div className="mb-2 flex items-center gap-2 text-sm text-gray-500 dark:text-slate-400">
                <Award
                  size={16}
                  className="text-amber-500 dark:text-amber-400"
                />
                Most productive day
              </div>

              <p className="text-lg font-bold text-[#202C45] dark:text-slate-100">
                {mostProductiveDay
                  ? formatDay(mostProductiveDay.date)
                  : "No activity yet"}
              </p>

              <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">
                {mostProductiveDay
                  ? `${mostProductiveDay.completed} tasks completed`
                  : "Complete a task to get started"}
              </p>
            </div>
          </div>

          {/* TODAY HIGHLIGHT */}
          <div className="mb-6 flex items-center justify-between gap-3 rounded-xl border border-indigo-100 bg-indigo-50/60 p-4 dark:border-indigo-900 dark:bg-indigo-950/40">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white text-indigo-600 shadow-sm dark:bg-slate-800 dark:text-indigo-300">
                <CalendarDays size={19} />
              </div>

              <div>
                <p className="text-sm font-semibold text-[#202C45] dark:text-slate-100">
                  Today's progress
                </p>

                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Tasks completed today
                </p>
              </div>
            </div>

            <p className="text-2xl font-bold text-indigo-700 dark:text-indigo-300">
              {todayActivity?.completed ?? 0}
            </p>
          </div>

          {/* CHART */}
          {!hasActivity ? (
            <div className="flex h-44 flex-col items-center justify-center rounded-xl border border-dashed border-gray-200 px-4 text-center dark:border-slate-700">
              <Activity
                size={27}
                className="mb-2 text-gray-400 dark:text-slate-500"
              />

              <p className="text-sm font-semibold text-[#202C45] dark:text-slate-100">
                No completed tasks this week
              </p>

              <p className="mt-1 text-xs text-gray-500 dark:text-slate-400">
                Your activity will appear here as you complete tasks.
              </p>
            </div>
          ) : (
            <div>
              <div className="mb-5 flex items-center justify-between">
                <h3 className="text-sm font-semibold text-[#202C45] dark:text-slate-100">
                  Completion activity
                </h3>

                <span className="text-xs text-slate-400 dark:text-slate-500">
                  Tasks per day
                </span>
              </div>

              <div className="flex h-48 items-end justify-between gap-2 px-1 sm:gap-4">
                {days.map((day) => {
                  const height =
                    day.completed === 0
                      ? 5
                      : Math.max(8, (day.completed / maxCompleted) * 100);

                  const isToday = day.date === todayKey;

                  return (
                    <div
                      key={day.date}
                      className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-2"
                    >
                      <span className="text-xs font-semibold text-[#202C45] dark:text-slate-200">
                        {day.completed > 0 ? day.completed : ""}
                      </span>

                      <div className="flex h-32 w-full items-end justify-center">
                        <div
                          role="img"
                          aria-label={`${day.completed} tasks completed on ${formatFullDate(day.date)}`}
                          title={`${day.completed} tasks completed on ${formatFullDate(day.date)}`}
                          className={`w-full max-w-10 rounded-t-lg transition-all duration-500 ${
                            day.completed > 0
                              ? isToday
                                ? "bg-indigo-500 hover:bg-indigo-600"
                                : "bg-[#385F71] hover:bg-[#202C45] dark:bg-slate-500 dark:hover:bg-slate-400"
                              : "bg-gray-100 dark:bg-slate-700"
                          }`}
                          style={{ height: `${height}%` }}
                        />
                      </div>

                      <div className="flex flex-col items-center gap-0.5">
                        <span
                          className={`text-xs ${
                            isToday
                              ? "font-bold text-indigo-600 dark:text-indigo-400"
                              : "text-gray-500 dark:text-slate-400"
                          }`}
                        >
                          {formatDay(day.date)}
                        </span>

                        {isToday && (
                          <span className="text-[10px] font-semibold text-indigo-500 dark:text-indigo-400">
                            Today
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="mt-5 flex flex-wrap items-center gap-4 border-t border-slate-100 pt-4 dark:border-slate-700">
                <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <span className="h-2.5 w-2.5 rounded-sm bg-[#385F71] dark:bg-slate-500" />
                  Previous days
                </div>

                <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <span className="h-2.5 w-2.5 rounded-sm bg-indigo-500" />
                  Today
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </section>
  );
}
