import React, { useEffect, useState } from 'react';
import { Text } from 'folds';
import { useSetting } from '../../state/hooks/settings';
import { settingsAtom } from '../../state/settings';
import { timeHourMinuteInZone } from '../../utils/time';

const MINUTE_MS = 60_000;

/** A user's local time, from the time zone on their profile; it follows the clock each minute. */
export function UserLocalTime({ timeZone }: { timeZone: string }) {
  const [hour24Clock] = useSetting(settingsAtom, 'hour24Clock');
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const tick = () => {
      const ts = Date.now();
      setNow(ts);
      // the next minute boundary, so the shown minute never lags
      timer = setTimeout(tick, MINUTE_MS - (ts % MINUTE_MS));
    };
    timer = setTimeout(tick, MINUTE_MS - (Date.now() % MINUTE_MS));
    return () => clearTimeout(timer);
  }, []);

  return (
    <Text size="T200" priority="300" title={timeZone}>
      {timeHourMinuteInZone(now, timeZone, hour24Clock)} local time
    </Text>
  );
}
