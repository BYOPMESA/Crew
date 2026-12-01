import { getMe } from './lib/api.js';
import { navigate, route, start } from './lib/router.js';
import { basicsScreen } from './screens/basics.js';
import { loginScreen, signupScreen } from './screens/auth.js';
import { homeScreen } from './screens/home.js';
import { inviteScreen } from './screens/invite.js';
import { joinScreen } from './screens/join.js';
import { waitingScreen } from './screens/waiting.js';
import { welcomeScreen } from './screens/welcome.js';
import { preferencesScreen } from './screens/preferences.js';
import { profileScreen } from './screens/profile.js';
import { tripScreen } from './screens/trip.js';
import { destinationScreen, picksScreen } from './screens/destination.js';
import { planScreen } from './screens/plan.js';
import { stayDetailScreen, staysScreen } from './screens/stays.js';
import { voteScreen } from './screens/vote.js';
import { expensesScreen } from './screens/expenses.js';
import { settleScreen } from './screens/settle.js';
import { meScreen } from './screens/me.js';
import { experiencesScreen } from './screens/experiences.js';

/** Wrap a screen so it only renders for a signed-in user; otherwise go to /login and come back after. */
const protectedRoute = (screen) => async (ctx) => {
  const me = await getMe();
  if (!me) {
    navigate(`/login?next=${encodeURIComponent(location.pathname)}`, { replace: true });
    return;
  }
  return screen(me, ctx);
};

/** Login/signup are pointless when already signed in. */
const guestRoute = (screen) => async (ctx) => {
  if (await getMe()) {
    navigate('/', { replace: true });
    return;
  }
  return screen(ctx);
};

route('/login', guestRoute(loginScreen));
route('/signup', guestRoute(signupScreen));
route('/', protectedRoute(homeScreen));
route('/profile', protectedRoute(profileScreen));
route('/trips/:id', protectedRoute(tripScreen));
route('/trips/:id/preferences', protectedRoute(preferencesScreen));
route('/trips/:id/basics', protectedRoute(basicsScreen));
route('/trips/:id/where', protectedRoute(destinationScreen)); // A07: the one Where-to entry; picks (A08) is reachable from it
route('/trips/:id/picks', protectedRoute(picksScreen));
route('/trips/:id/plan', protectedRoute(planScreen));
route('/trips/:id/stays', protectedRoute(staysScreen));
route('/trips/:id/stays/:stayId', protectedRoute(stayDetailScreen));
route('/trips/:id/experiences', protectedRoute(experiencesScreen));
route('/trips/:id/vote', protectedRoute(voteScreen));
route('/trips/:id/expenses', protectedRoute(expensesScreen));
route('/trips/:id/settle', protectedRoute(settleScreen));
route('/trips/:id/me', protectedRoute(meScreen));
route('/trips/:id/invite', protectedRoute(inviteScreen));
route('/trips/:id/welcome', protectedRoute(welcomeScreen));
route('/trips/:id/waiting', protectedRoute(waitingScreen));
// Public: the invite landing works logged out; the screen itself decides what to offer.
route('/join/:token', joinScreen);

start(document.getElementById('app'));
