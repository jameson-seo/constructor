#!/bin/bash
# Use this script to compile your .cc files in dependency order.
# Assumes existence of syslibs.txt contains a list of any system 
# libraries imported.

# Arguments:
#   $1 = name of file containing list of .cc files
#   $2 = name of the output file (defaults to a.out if not specified)
#   $3 = linker options e.g. "-lX11"

cxx="${CXX:-/usr/local/bin/g++-15.2.0}"
if ! command -v "$cxx" >/dev/null 2>&1; then cxx="$(command -v g++)"; fi   # fall back to g++ on PATH
cxxflags="-std=c++20 -fmodules-ts -Wall -Wextra -g ${EXTRA_CXXFLAGS}"

if [ $# -lt 1 ]; then
  echo "Usage:  $0 list-filename [output-name [linkage flags]]" 1>&2
  exit 1
fi

if [ -e "syslibs.txt" ]; then
  for x in $(cat "syslibs.txt"); do
    # compile each system header unit once (gcm.cache location varies by platform)
    if ! find gcm.cache -name "${x}.gcm" 2>/dev/null | grep -q .; then
      echo $cxx $cxxflags -x c++-system-header -c $x
      $cxx $cxxflags -x c++-system-header -c $x || exit 1
    fi
  done
fi

if [ $# -eq 2 ]; then
  name="-o $2"
  link=""
elif [ $# -eq 3 ]; then
  name="-o $2"
  link="$3"
fi

for x in $(cat $1); do
  echo $cxx $cxxflags -c $x
  $cxx $cxxflags -c $x || exit 1
done

echo $cxx *.o $name $link
$cxx *.o $name $link

