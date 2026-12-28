#include "Circle.h"

double Circle::area() const {
    return 3.141592653589793 * radius * radius;
}

void Circle::scale(double factor) {
    radius *= factor;
}

double Circle::diameter() const {
    return radius * 2.0;
}
