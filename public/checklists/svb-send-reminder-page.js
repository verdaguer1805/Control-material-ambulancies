import { installSvbSendReminder } from './svb-send-reminder.js?v=310';
// Local photo previews must never navigate to a real submission.
if (!new URLSearchParams(location.search).has('local')) installSvbSendReminder();
