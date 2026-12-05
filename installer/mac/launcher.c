// Milo.app's front door on a Mac: a tiny native program (Apple silicon and Intel in one file) that runs Milo's
// start script (Resources/milo.sh). A bare script as the app made macOS treat Milo as an Intel app: it ran it
// through Rosetta and warned that Milo would stop opening in a future macOS.
#include <limits.h>
#include <libgen.h>
#include <mach-o/dyld.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <unistd.h>
int main(int argc, char **argv) {
  char exe[PATH_MAX], real[PATH_MAX], script[PATH_MAX];
  uint32_t n = sizeof exe;
  if (_NSGetExecutablePath(exe, &n) != 0 || !realpath(exe, real)) return 1;
  snprintf(script, sizeof script, "%s/../Resources/milo.sh", dirname(real));
  char *args[] = {"/bin/bash", script, NULL};
  execv("/bin/bash", args);
  perror("Milo");
  return 1;
}
