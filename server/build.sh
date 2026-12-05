#!/bin/bash
# Build the web server into build/server/uw-constructor-server(.exe).
# usage: bash server/build.sh      (then: build/server/uw-constructor-server --open)
# Uses CXX if set, else g++ on PATH. Needs a GCC with C++20 modules (g++ 14+).
set -e
root="$(cd "$(dirname "$0")/.." && pwd)"
build="$root/build/server"
mkdir -p "$build"; cd "$build"

cxx="${CXX:-g++}"
flags="-std=c++20 -fmodules-ts -Wall -Wextra -g ${EXTRA_CXXFLAGS}"
libs="-pthread"
webflags=""
case "$(uname -s)" in MINGW*|MSYS*|CYGWIN*)
  libs="$libs -lws2_32 -lmswsock"
  webflags="-D_WIN32_WINNT=0x0A00";; # httplib needs the Windows 10 API level
esac

for x in $(tr -d '\r' < "$root/src/syslibs.txt") cstdlib functional mutex; do
  find gcm.cache -name "$x.gcm" 2>/dev/null | grep -q . || $cxx $flags -x c++-system-header -c "$x"
done
for f in $(tr -d '\r' < "$root/src/order.txt"); do
  [ "$f" = "main.cc" ] && continue          # main.cc is the legacy terminal front end
  $cxx $flags -c "$root/src/$f"
done
$cxx $flags -c "$root/server/main.cc" -o server_main.o -I"$root/server"
# httplib lives in its own plain translation unit: it cannot share a file with module imports
$cxx -std=c++20 -O1 -Wall -Wextra $webflags -c "$root/server/web.cc" -o server_web.o -I"$root/third_party/httplib" -I"$root/server"
$cxx *.o -o uw-constructor-server $libs
echo "built: $build/uw-constructor-server"
