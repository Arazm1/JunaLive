package com.junalive.demo.dto.route;

import java.util.List;

public record TrainRouteDTO(
    int trainCode,
    String trainLine,
    boolean found,
    List<RouteStopDTO> route
) {}
