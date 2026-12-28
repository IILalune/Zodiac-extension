#pragma once
#include "Badge.h"

class Medal : public Badge {
public:
    using Badge::Badge;
    unsigned int rank() const { return 1; }
};
