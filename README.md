# UW Constructor

> A web-based evolution of [Constructor](https://github.com/jameson-seo/constructor), a C++20 terminal game built for a university course by Jameson Seo and [@muaazshafiq](https://github.com/muaazshafiq). This repo starts from that code and is being extended with a browser UI and computer opponents. The original course version is preserved in the repo linked above.

A University of Waterloo-themed version of Settlers of Catan, built in C++. Four builders compete on a shared board to be the first to reach 10 building points by placing roads and residences, trading resources with each other, and dealing with the geese, which move around the board and can wipe out half your resources if you're holding too many when a 7 gets rolled.

```
                          | 0|-- 0--| 1|
                           |         |
                            1   0     2
                           |   BRICK |
                | 2|-- 3--| 3|  3   | 4|-- 4--| 5|
                 |         |         |         |
                  5   1     6         7   2     8
                 |  ENERGY |         |   HEAT  |
      | 6|-- 9--| 7| 10   | 8|--10--| 9|  5   |BB|--11--|11|
       |         |         |         |         |         |
       12   3    13        14   4    15        16   5    17
       |  ENERGY |         |   PARK  |         |   HEAT  |
      |12|  4   |13|--18--|14|      |BB|--19--|16| 10   |17|
       |         |         |  GEESE  |         |         |
       20        21   6    22        23   7    24        25
       |         |   GLASS |         |   BRICK |         |
      |18|--26--|19| 11   |RB|--27--|21|  3   |22|--28--|23|
       |         |         |         |         |         |
       29   8    30        31   9    32        33  10    34
       |   HEAT  |         |   BRICK |         |   BRICK |
      |24|  8   |25|--35--|26|  2   |27|--36--|28|  6   |29|
       |         |         |         |         |         |
       37        38  11    39        40  12    41        42
       |         |  ENERGY |         |   WIFI  |         |
      |OB|--43--|31|  8   |32|--44--|33| 12   |34|--45--|35|
       |         |         |         |         |         |
       46  13    47        48  14    49        50  15    51
       |  ENERGY |         |   WIFI  |         |   GLASS |
      |36|  5   |37|--52--|RB| 11   |39|--53--|YB|  4   |41|
       |         |         |         |         |         |
       54        55  16    56        57  17    58        59
       |         |   WIFI  |         |   GLASS |         |
      |OB|--60--|43|  6   |44|--61--|45|  9   |46|--62--|47|
                 |         |         |         |
                 63        64  18    65        66
                 |         |   GLASS |         |
                |48|--67--|49|  9   |YB|--68--|51|
                           |         |
                           69        70
                           |         |
                          |52|--71--|53|
```

## What is Constructor?

The board is made up of 19 tiles arranged in the shape of the UW campus, each producing one of five resources (brick, energy, glass, heat, WiFi) when its number gets rolled. Players start by placing two basements each, then take turns rolling, building roads and residences, upgrading their residences into houses and towers, and trading resources with each other. Rolling a 7 moves the geese to a new tile, anyone holding too many resources loses half of them, and you can steal from an opponent whose residence is on the tile the geese land on. First builder to 10 points wins.

## Features

- Full game loop: setup, rolling, building, trading, and a play-again option at the end
- Manual or randomized dice rolls
- Random or file-based board generation, with a seed option for reproducible games
- Save and load, pause a game mid-play and pick it back up later

## Commands

**Rolling**
| Command | Description |
|---|---|
| `roll` | Roll the dice for your turn |
| `load` | Switch to manually entered rolls |
| `fair` | Switch to randomized rolls |

**Building and trading**
| Command | Description |
|---|---|
| `build-road <edge#>` | Build a road on the given edge |
| `build-res <vertex#>` | Build a residence on the given vertex |
| `improve <vertex#>` | Upgrade a residence (basement → house → tower) |
| `trade <colour> <give> <take>` | Offer another builder a resource trade |

**Info and other**
| Command | Description |
|---|---|
| `board` | Reprint the board |
| `status` | Show every builder's points and resources |
| `residences` | Show your own residences |
| `save <file>` | Save the current game |
| `next` | End your turn |
| `help` | List all commands |

## Running it

```bash
bash compile.sh order.txt constructor
./constructor

./constructor -seed 42              # reproducible game
./constructor -random-board         # random tile layout
./constructor -board mylayout.txt   # custom layout file
./constructor -load save.sv         # resume a saved game
```

## Project structure

```
Board.cc / Tile.cc / Vertex.cc / Edge.cc / Road.cc   the board and its pieces
Builder.cc                                           player state, resources, residences
Dice.cc / LoadedDice.cc / FairDice.cc                 dice rolling
BoardSetup.cc / FileSetup.cc / RandomSetup.cc         board generation
Game.cc                                               turn loop and commands
main.cc                                               entry point, command-line flags
```

## Built with C++20

Co-authored with [@muaazshafiq](https://github.com/muaazshafiq)
