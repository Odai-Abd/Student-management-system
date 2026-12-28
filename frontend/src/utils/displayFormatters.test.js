import { formatDays, formatGradeStatus, formatTermName } from "./displayFormatters";

describe("display formatters", () => {
  test("translates English semester names and preserves the academic year", () => {
    expect(formatTermName("Second Semester 2026/2027"))
      .toBe("الفصل الدراسي الثاني 2026/2027");
  });

  test("translates weekday abbreviations to Arabic names", () => {
    expect(formatDays("Sun Tue")).toBe("الأحد، الثلاثاء");
  });

  test("translates incomplete grade status", () => {
    expect(formatGradeStatus("incomplete")).toBe("غير مكتمل");
  });

  test("leaves already localized weekday names readable", () => {
    expect(formatDays("الأحد، الثلاثاء")).toBe("الأحد، الثلاثاء");
  });
});
