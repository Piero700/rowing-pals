import { DateTimePickerAndroid } from "@react-native-community/datetimepicker";
import { Platform } from "react-native";
import { dayDate, isoDay } from "@/lib/dates";
import { GroupField, GroupLink } from "./Grouped";

type Props = { label: string; value: string | null; onChange: (iso: string) => void; startAt: Date; min?: Date; max?: Date };

/** A row that opens the phone's own calendar. Days are "YYYY-MM-DD" on the local calendar. */
export function DateField({ label, value, onChange, startAt, min, max }: Props) {
  if (Platform.OS !== "android") {
    return <GroupField label={label} placeholder="YYYY-MM-DD" value={value ?? ""} onChangeText={onChange} />;
  }
  const open = () =>
    DateTimePickerAndroid.open({
      mode: "date", value: value ? dayDate(value) : startAt, minimumDate: min, maximumDate: max,
      onChange: (event, date) => {
        if (event.type === "set" && date) onChange(isoDay(date));
      },
    });
  const shown = value ? dayDate(value).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }) : null;
  return <GroupLink label={label} value={shown} placeholder="Add" onPress={open} />;
}
