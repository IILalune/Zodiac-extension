#pragma once
#include "Circle.h"

class Disk : public Circle {
public:
    using Circle::Circle;
    double thickness() const { return 1.0; }
};
