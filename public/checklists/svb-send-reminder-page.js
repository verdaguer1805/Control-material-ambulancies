import { installSvbSendReminder } from './svb-send-reminder.js?v=293';
// Local photo previews must never navigate to a real submission.
if (!new URLSearchParams(location.search).has('local')) installSvbSendReminder();
