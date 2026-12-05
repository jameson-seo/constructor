module LoadedDice;

import <iostream>;

int LoadedDice::roll() {
    int value;
    std::cout << "Input a roll between 2 and 12: ";
    while (!(std::cin >> value) || value < 2 || value > 12) {
        if (std::cin.eof()) return 0; // caller must check for EOF
        if (std::cin.fail()) {
            std::cin.clear();
            std::cin.ignore(10000, '\n');
        }
        std::cout << "Invalid roll." << std::endl;
        std::cout << "Input a roll between 2 and 12: ";
    }
    return value;
}
